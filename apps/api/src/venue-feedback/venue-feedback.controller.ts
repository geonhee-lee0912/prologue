import { Body, Controller, Delete, Get, Header, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserData } from '../auth/types/jwt-payload';
import { VenueFeedbackService } from './venue-feedback.service';

@ApiTags('venue-feedback')
@ApiBearerAuth()
@Controller('v1')
export class VenueFeedbackController {
  constructor(private readonly feedback: VenueFeedbackService) {}

  @Get('me/venue-visits')
  @Header('Cache-Control', 'private, no-store')
  visits(@CurrentUser() user: CurrentUserData) {
    return this.feedback.visits(user.userId);
  }

  @Get('appointments/:appointmentId/venue-feedback')
  @Header('Cache-Control', 'private, no-store')
  own(@CurrentUser() user: CurrentUserData, @Param('appointmentId') appointmentId: string) {
    return this.feedback.own(user.userId, appointmentId);
  }

  @Put('appointments/:appointmentId/venue-feedback')
  @Header('Cache-Control', 'private, no-store')
  save(@CurrentUser() user: CurrentUserData, @Param('appointmentId') appointmentId: string, @Body() input: unknown) {
    return this.feedback.save(user.userId, appointmentId, input);
  }

  @Delete('appointments/:appointmentId/venue-feedback')
  @Header('Cache-Control', 'private, no-store')
  remove(@CurrentUser() user: CurrentUserData, @Param('appointmentId') appointmentId: string) {
    return this.feedback.remove(user.userId, appointmentId);
  }

  @Get('venues/:venueId/feedback-summary')
  @Header('Cache-Control', 'private, no-store')
  summary(@Param('venueId') venueId: string) {
    return this.feedback.summary(venueId);
  }
}
