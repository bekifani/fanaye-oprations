import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

/** Personal notes. Only the owner can edit; shared notes are readable by the team. */
@Injectable()
export class NotesService {
  constructor(private prisma: PrismaService) {}

  async list(user: AuthUser, q: { folderId?: string; search?: string; projectId?: string }) {
    const search = q.search?.trim();
    return this.prisma.note.findMany({
      where: {
        OR: [{ ownerId: user.sub }, { shared: true }],
        ...(q.folderId ? { folderId: q.folderId, ownerId: user.sub } : {}),
        ...(q.projectId ? { projectId: q.projectId } : {}),
        ...(search ? { title: { contains: search, mode: 'insensitive' } } : {}),
      },
      orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
      include: { folder: { select: { id: true, name: true, color: true } }, owner: { select: { id: true, fullName: true } } },
    });
  }

  async get(user: AuthUser, id: string) {
    const note = await this.prisma.note.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Note not found');
    if (note.ownerId !== user.sub && !note.shared) throw new ForbiddenException('You do not have access to this note');
    return note;
  }

  async create(user: AuthUser, dto: Record<string, any>) {
    return this.prisma.note.create({
      data: {
        ownerId: user.sub,
        title: String(dto.title ?? '').slice(0, 200),
        content: dto.content ?? undefined,
        folderId: dto.folderId || null,
        projectId: dto.projectId || null,
      },
    });
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    const note = await this.prisma.note.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Note not found');
    if (note.ownerId !== user.sub) throw new ForbiddenException('Only the owner can edit this note');
    const data: Record<string, any> = {};
    for (const k of ['title', 'content', 'pinned', 'shared']) if (dto[k] !== undefined) data[k] = dto[k];
    if (dto.folderId !== undefined) data.folderId = dto.folderId || null;
    return this.prisma.note.update({ where: { id }, data });
  }

  async remove(user: AuthUser, id: string) {
    const note = await this.prisma.note.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Note not found');
    if (note.ownerId !== user.sub) throw new ForbiddenException('Only the owner can delete this note');
    await this.prisma.note.delete({ where: { id } });
    return { ok: true };
  }

  async folders(user: AuthUser) {
    return this.prisma.noteFolder.findMany({
      where: { ownerId: user.sub },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { notes: true } } },
    });
  }

  async createFolder(user: AuthUser, dto: Record<string, any>) {
    const name = String(dto.name ?? '').trim();
    if (!name) throw new BadRequestException('Give the folder a name');
    try {
      return await this.prisma.noteFolder.create({ data: { name, ownerId: user.sub, color: dto.color || null } });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('You already have a folder with that name');
      throw err;
    }
  }

  async updateFolder(user: AuthUser, id: string, dto: Record<string, any>) {
    const folder = await this.prisma.noteFolder.findUnique({ where: { id } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== user.sub) throw new ForbiddenException('Only the owner can edit this folder');
    return this.prisma.noteFolder.update({ where: { id }, data: { name: dto.name ?? folder.name, color: dto.color ?? folder.color } });
  }

  async removeFolder(user: AuthUser, id: string) {
    const folder = await this.prisma.noteFolder.findUnique({ where: { id } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== user.sub) throw new ForbiddenException('Only the owner can delete this folder');
    await this.prisma.noteFolder.delete({ where: { id } });
    return { ok: true };
  }
}
