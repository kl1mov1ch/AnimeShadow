import { compactFrame, compactFrameSelect } from "../lib/compact-frame.js";
import type { Prisma, PrismaClient } from "@animeshadow/db";
import { proActive } from "../lib/pro.js";
import type {
  Comment,
  CommentAuthor,
  CommentQuery,
  CommentMark,
  CreateCommentInput,
  CreateCommentReportInput,
} from "@animeshadow/shared";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "../lib/errors.js";
import type { AchievementService } from "./achievement.service.js";

export interface CommentServiceDeps {
  prisma: PrismaClient;
  proForAll?: boolean;
  achievements?: AchievementService;
}

const COMMENT_INCLUDE = {
  user: {
    select: {
      id: true,
      displayName: true,
      username: true,
      avatarFrame: true,
      avatarUrl: true,
      proSince: true,
      trialUntil: true,
      proUntil: true,
      showcaseAchievementIds: true,
      titlePrefix: true,
      titleIcon: true,
    },
  },
} satisfies Prisma.CommentInclude;

type Row = Prisma.CommentGetPayload<{ include: typeof COMMENT_INCLUDE }>;

export class CommentService {
  private readonly prisma: PrismaClient;
  private readonly proForAll: boolean;
  private readonly achievements?: AchievementService;

  constructor(deps: CommentServiceDeps) {
    this.prisma = deps.prisma;
    this.proForAll = deps.proForAll ?? false;
    this.achievements = deps.achievements;
  }

  async list(
    animeId: number,
    query: CommentQuery,
    viewerId?: string,
  ): Promise<{ comments: Comment[]; count: number }> {
    const where: Prisma.CommentWhereInput = { animeId };
    if (query.onlyAnon) where.mode = "ANON";
    if (query.onlyDonor) where.user = { proSince: { not: null } };

    const rows = await this.prisma.comment.findMany({
      where,
      include: COMMENT_INCLUDE,
      orderBy:
        query.sort === "old"
          ? { createdAt: "asc" }
          : query.sort === "top"
            ? [{ likeCount: "desc" }, { createdAt: "desc" }]
            : { createdAt: "desc" },
      take: 400,
    });

    const myVotes = viewerId
      ? new Map(
          (
            await this.prisma.commentVote.findMany({
              where: { userId: viewerId, commentId: { in: rows.map((r) => r.id) } },
              select: { commentId: true, value: true },
            })
          ).map((v) => [v.commentId, v.value]),
        )
      : new Map<string, number>();

    const dtos = rows.map((row) => this.toDto(row, myVotes.get(row.id) ?? 0));
    const byId = new Map(dtos.map((c) => [c.id, c]));
    const roots: Comment[] = [];
    for (const c of dtos) {
      if (c.parentId && byId.has(c.parentId)) {
        byId.get(c.parentId)!.replies.push(c);
      } else {
        roots.push(c);
      }
    }
    // replies always chronological
    for (const c of dtos) {
      c.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    return { comments: roots, count: rows.length };
  }

  async create(userId: string, input: CreateCommentInput): Promise<Comment> {
    const author = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isBanned: true },
    });
    if (author?.isBanned) throw new UnauthorizedError("This account has been suspended.");

    let anonSeq: number | null = null;
    if (input.mode === "ANON") {
      const existing = await this.prisma.comment.findFirst({
        where: { userId, animeId: input.animeId, anonSeq: { not: null } },
        select: { anonSeq: true },
      });
      if (existing?.anonSeq != null) {
        anonSeq = existing.anonSeq;
      } else {
        const top = await this.prisma.comment.aggregate({
          where: { animeId: input.animeId },
          _max: { anonSeq: true },
        });
        anonSeq = (top._max.anonSeq ?? 1000) + 1;
      }
    }

    // One level of replies: answering a reply joins its thread.
    let parentId = input.parentId ?? null;
    if (parentId) {
      const parent = await this.prisma.comment.findUnique({ where: { id: parentId }, select: { parentId: true, animeId: true } });
      if (!parent || parent.animeId !== input.animeId) throw new NotFoundError("Комментарий не найден.");
      parentId = parent.parentId ?? parentId;
    }

    const row = await this.prisma.comment.create({
      data: {
        animeId: input.animeId,
        userId,
        parentId,
        body: input.body,
        // Replies follow their thread; only a top comment carries a moment.
        ...(input.episode != null && input.atSeconds != null && !parentId ? { episode: input.episode, atSeconds: input.atSeconds } : {}),
        mode: input.mode,
        anonSeq,
      },
      include: COMMENT_INCLUDE,
    });
    this.achievements?.recomputeSoon(userId);
    return this.toDto(row, 0);
  }

  async edit(userId: string, id: string, body: string): Promise<Comment> {
    const owned = await this.prisma.comment.findUnique({ where: { id } });
    // A removed comment stays removed: editing it would put new text up
    // under a moderator's "[удалено]".
    if (!owned || owned.deletedAt) throw new NotFoundError("Комментарий не найден.");
    if (owned.userId !== userId) throw new ForbiddenError();
    const row = await this.prisma.comment.update({
      where: { id },
      data: { body, editedAt: new Date() },
      include: COMMENT_INCLUDE,
    });
    return this.toDto(row, 0);
  }

  async remove(userId: string, id: string): Promise<void> {
    const owned = await this.prisma.comment.findUnique({ where: { id } });
    if (!owned) throw new NotFoundError("Комментарий не найден.");
    if (owned.userId !== userId) throw new ForbiddenError();
    await this.prisma.comment.update({
      where: { id },
      data: { deletedAt: new Date(), body: "" },
    });
  }

  /** Same soft-delete as `remove()`, but for /admin/comments — moderating
   * someone else's comment, so it deliberately skips the ownership check. */
  async adminRemove(id: string): Promise<void> {
    const owned = await this.prisma.comment.findUnique({ where: { id } });
    if (!owned) throw new NotFoundError("Комментарий не найден.");
    await this.prisma.$transaction([
      this.prisma.comment.update({ where: { id }, data: { deletedAt: new Date(), body: "" } }),
      this.prisma.commentReport.updateMany({ where: { commentId: id, status: "OPEN" }, data: { status: "RESOLVED" } }),
    ]);
  }

  /**
   * A complaint about someone else's comment. One per person per comment:
   * a second one replaces the reason instead of piling up.
   */
  async report(userId: string, id: string, input: CreateCommentReportInput): Promise<{ already: boolean }> {
    const target = await this.prisma.comment.findUnique({ where: { id }, select: { userId: true, deletedAt: true } });
    if (!target || target.deletedAt) throw new NotFoundError("Комментарий не найден.");
    if (target.userId === userId) throw new BadRequestError("Нельзя пожаловаться на свой комментарий.");
    const existing = await this.prisma.commentReport.findUnique({
      where: { commentId_reporterId: { commentId: id, reporterId: userId } },
      select: { id: true },
    });
    const data = { reason: input.reason, note: input.note || null, status: "OPEN" };
    if (existing) await this.prisma.commentReport.update({ where: { id: existing.id }, data });
    else await this.prisma.commentReport.create({ data: { ...data, commentId: id, reporterId: userId } });
    return { already: existing != null };
  }

  /** Moderation found nothing wrong: the open complaints are closed, the comment stays. */
  async dismissReports(id: string): Promise<{ dismissed: number }> {
    const r = await this.prisma.commentReport.updateMany({ where: { commentId: id, status: "OPEN" }, data: { status: "DISMISSED" } });
    return { dismissed: r.count };
  }

  /** One episode's comments tied to moments, as marks for the player's bar (two hundred at most). */
  async marks(animeId: number, episode: number): Promise<CommentMark[]> {
    const rows = await this.prisma.comment.findMany({
      where: { animeId, episode, atSeconds: { not: null }, deletedAt: null, parentId: null },
      orderBy: [{ likeCount: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: { id: true, atSeconds: true, body: true, mode: true, anonSeq: true, user: { select: { displayName: true, ...compactFrameSelect, avatarUrl: true } } },
    });
    return rows
      .map((r) => {
        // A quoted reply keeps only its own words.
        const text = r.body.replace(/^(>.*\n)+\n?/, "").trim();
        const anon = r.mode === "ANON";
        return {
          id: r.id,
          atSeconds: r.atSeconds!,
          body: text.length > 140 ? `${text.slice(0, 139)}…` : text,
          author: anon ? `Аниме-ниндзя #${r.anonSeq ?? 0}` : r.user.displayName,
          avatarFrame: anon ? null : compactFrame(r.user),
          avatarUrl: anon ? null : r.user.avatarUrl,
        };
      })
      .sort((a, b) => a.atSeconds - b.atSeconds);
  }

  async vote(userId: string, id: string, value: -1 | 0 | 1): Promise<Comment> {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundError("Комментарий не найден.");

    await this.prisma.$transaction(async (tx) => {
      if (value === 0) {
        await tx.commentVote.deleteMany({ where: { commentId: id, userId } });
      } else {
        await tx.commentVote.upsert({
          where: { commentId_userId: { commentId: id, userId } },
          create: { commentId: id, userId, value },
          update: { value },
        });
      }
      const [likes, dislikes] = await Promise.all([
        tx.commentVote.count({ where: { commentId: id, value: 1 } }),
        tx.commentVote.count({ where: { commentId: id, value: -1 } }),
      ]);
      await tx.comment.update({
        where: { id },
        data: { likeCount: likes, dislikeCount: dislikes },
      });
    });

    const row = await this.prisma.comment.findUniqueOrThrow({
      where: { id },
      include: COMMENT_INCLUDE,
    });
    return this.toDto(row, value);
  }

  private toDto(row: Row, myVote: number): Comment {
    const deleted = row.deletedAt != null;
    const anon = row.mode === "ANON";
    const author: CommentAuthor = deleted
      ? {
          kind: "deleted",
          id: null,
          displayName: "[удалено]",
          username: null,
          avatarUrl: null,
          rank: null,
          isPro: false,
          showcaseAchievementIds: [],
          titlePrefix: null,
          titleIcon: null,
        }
      : anon
        ? {
            kind: "anon",
            id: null,
            displayName: `Аниме-ниндзя #${row.anonSeq ?? 0}`,
            username: null,
            avatarUrl: null,
            rank: null,
            isPro: false,
            showcaseAchievementIds: [],
            titlePrefix: null,
            titleIcon: null,
          }
        : {
            kind: "user",
            id: row.userId,
            displayName: row.user.displayName,
            username: row.user.username,
            avatarFrame: compactFrame(row.user),
            avatarUrl: row.user.avatarUrl,
            rank: null,
            isPro: this.proForAll || proActive(row.user),
            showcaseAchievementIds: row.user.showcaseAchievementIds,
            // Saving these already requires real PRO (not proForAll), so no
            // extra gate is needed here beyond passing the stored value through.
            titlePrefix: row.user.titlePrefix,
            titleIcon: row.user.titleIcon as CommentAuthor["titleIcon"],
          };

    return {
      id: row.id,
      animeId: row.animeId,
      parentId: row.parentId,
      body: row.body,
      episode: deleted ? null : row.episode,
      atSeconds: deleted ? null : row.atSeconds,
      mode: row.mode as Comment["mode"],
      author,
      likeCount: row.likeCount,
      dislikeCount: row.dislikeCount,
      myVote: (myVote === 1 ? 1 : myVote === -1 ? -1 : 0) as Comment["myVote"],
      editedAt: row.editedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      replies: [],
    };
  }
}
