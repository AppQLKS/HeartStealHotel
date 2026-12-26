import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Res } from '@nestjs/common';
import { ApiProperty, ApiTags, ApiProduces, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { IsBoolean, IsString, Matches, MaxLength } from 'class-validator';
import type { Response } from 'express';
import type { GuestStay } from '../auth/auth.types.js';
import { CurrentStay, GuestAuth } from '../auth/decorators.js';
import { ChatService } from './chat.service.js';

class AskDto {
  @ApiProperty({ maxLength: 2000 })
  @IsString() @Matches(/\S/) @MaxLength(2000)
  message: string;
}

class RatingDto {
  @ApiProperty()
  @IsBoolean()
  helpful: boolean;
}

@ApiTags('guest')
@Controller('me/chat')
@GuestAuth()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  history(@CurrentStay() stay: GuestStay) {
    return this.chat.history(stay.id);
  }

  @Patch(':id/rating')
  rate(@CurrentStay() stay: GuestStay, @Param('id', ParseIntPipe) id: number, @Body() body: RatingDto) {
    return this.chat.rate(stay.id, id, body.helpful);
  }

  @Post()
  @HttpCode(200)
  @ApiProduces('text/plain')
  @ApiTooManyRequestsResponse({ description: 'Chatbot đang bận, vui lòng thử lại.' })
  async ask(@CurrentStay() stay: GuestStay, @Body() body: AskDto, @Res() res: Response) {
    const question = body.message.trim();
    const client = new AbortController();
    const signal = AbortSignal.any([client.signal, AbortSignal.timeout(45000)]);
    res.once('close', () => client.abort());
    res.status(200).set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    let answer = '';
    try {
      for await (const part of this.chat.reply(question, signal)) {
        signal.throwIfAborted();
        if (!part) continue;
        answer += part;
        res.write(part);
      }
      signal.throwIfAborted();
      if (!answer || res.destroyed) return res.destroy();
      await this.chat.save(stay.id, question, answer);
      res.end();
    } catch (error) {
      if (res.destroyed) return;
      if (res.headersSent) { res.destroy(); return; }
      const busy = (error as { statusCode?: number } | null)?.statusCode === 429;
      if (busy) res.set('Retry-After', '60');
      res.status(busy ? 429 : 503).end(busy ? 'Chatbot đang bận, bạn thử lại sau ít phút nhé.' : 'Chatbot chưa sẵn sàng. Vui lòng thử lại.');
    }
  }
}
