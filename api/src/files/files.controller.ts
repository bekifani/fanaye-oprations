import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { RequirePermission } from '../common/decorators';
import { FilesService, MAX_COVER_BYTES } from './files.service';

@RequirePermission('page.tasks')
@Controller('files')
export class FilesController {
  constructor(private files: FilesService) {}

  /** Multipart image upload to Cloudinary. Field name: `file`. */
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_COVER_BYTES },
      fileFilter: (_req, file, cb) => {
        const mime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
        if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) cb(null, true);
        else cb(new BadRequestException(`Image type not allowed: ${file.mimetype}`), false);
      },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.files.uploadImage(file);
  }
}
