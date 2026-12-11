import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, RequirePermission } from '../common/decorators';
import { NotesService } from './notes.service';

class CreateNoteDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() content?: unknown;
  @IsOptional() @IsString() folderId?: string;
  @IsOptional() @IsString() projectId?: string;
}

class UpdateNoteDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() content?: unknown;
  @IsOptional() @IsBoolean() pinned?: boolean;
  @IsOptional() @IsBoolean() shared?: boolean;
  @IsOptional() @IsString() folderId?: string;
}

class FolderDto {
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsString() color?: string;
}

@RequirePermission('page.workspace')
@Controller('notes')
export class NotesController {
  constructor(private svc: NotesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('folderId') folderId?: string, @Query('search') search?: string, @Query('projectId') projectId?: string) {
    return this.svc.list(user, { folderId, search, projectId });
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateNoteDto) {
    return this.svc.create(user, dto);
  }

  @Get('folders')
  folders(@CurrentUser() user: AuthUser) {
    return this.svc.folders(user);
  }

  @Post('folders')
  createFolder(@CurrentUser() user: AuthUser, @Body() dto: FolderDto) {
    return this.svc.createFolder(user, dto);
  }

  @Patch('folders/:id')
  updateFolder(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: FolderDto) {
    return this.svc.updateFolder(user, id, dto);
  }

  @Delete('folders/:id')
  removeFolder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.removeFolder(user, id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateNoteDto) {
    return this.svc.update(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user, id);
  }
}
