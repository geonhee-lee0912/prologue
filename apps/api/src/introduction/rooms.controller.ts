import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AppointmentResultDto, PersonMessageDto, RoomDto, RoomMessagesDto, RoomsDto } from '@prologue/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserData } from '../auth/types/jwt-payload';
import { RoomAppointmentDeclineDto, RoomAppointmentDto } from './dto/room-appointment.dto';
import { RoomMessageDto } from './dto/room-message.dto';
import { RoomReportDto } from './dto/room-report.dto';
import { RoomsService } from './rooms.service';

/**
 * 사람 대화방 — 사람과의 대화 설계 4·7장. 대화방 번호는 편지 번호, 본인 대화방만.
 * 화면: 친구 탭·대화 목록·대화방·지난 대화
 */
@ApiTags('rooms')
@ApiBearerAuth()
@Controller('v1/rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @ApiOperation({ summary: '내 대화방 — 진행 중과 끝난 대화(나간 것·끊긴 것 빼고)' })
  list(@CurrentUser() user: CurrentUserData): Promise<RoomsDto> {
    return this.rooms.list(user.userId);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: '메시지 — after 를 주면 그 뒤의 것만' })
  @ApiQuery({ name: 'after', required: false })
  messages(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Query('after') after?: string): Promise<RoomMessagesDto> {
    return this.rooms.messages(user.userId, id, after || undefined);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: '보내기 — 같은 보낼 번호면 처음 것을 돌려준다' })
  send(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: RoomMessageDto): Promise<PersonMessageDto> {
    return this.rooms.send(user.userId, id, { clientId: dto.clientId, text: dto.text });
  }

  @Post(':id/appointments')
  @ApiOperation({ summary: '약속 보내기 — 새 제안·내 제안 고치기(editOf)·다른 날 제안(replyTo). 같은 보낼 번호면 처음 것' })
  propose(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: RoomAppointmentDto): Promise<AppointmentResultDto> {
    return this.rooms.propose(user.userId, id, {
      clientId: dto.clientId, when: dto.when, place: dto.place, address: dto.address, venueId: dto.venueId, replyTo: dto.replyTo, editOf: dto.editOf,
    });
  }

  @Post(':id/appointments/:aid/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '받은 약속 수락 — 그사이 바뀌었으면 409' })
  accept(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Param('aid') aid: string): Promise<AppointmentResultDto> {
    return this.rooms.acceptAppointment(user.userId, id, aid);
  }

  @Post(':id/appointments/:aid/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '받은 약속에 "아직은" — 거절 문장이 글로 남는다' })
  decline(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Param('aid') aid: string, @Body() dto: RoomAppointmentDeclineDto): Promise<AppointmentResultDto> {
    return this.rooms.declineAppointment(user.userId, id, aid, { clientId: dto.clientId });
  }

  @Post(':id/appointments/:aid/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '확정된 앞으로의 약속 취소 — 둘 중 누구나' })
  cancel(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Param('aid') aid: string): Promise<AppointmentResultDto> {
    return this.rooms.cancelAppointment(user.userId, id, aid);
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '정중히 끝내기 — 두 사람 모두에게 끝나고 상대에게는 갈피가 전한다' })
  end(@CurrentUser() user: CurrentUserData, @Param('id') id: string): Promise<RoomDto> {
    return this.rooms.end(user.userId, id);
  }

  @Post(':id/faded')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '끝났어요 알리기 — 성립 뒤 내 말에 답이 없을 때만' })
  faded(@CurrentUser() user: CurrentUserData, @Param('id') id: string): Promise<RoomDto> {
    return this.rooms.faded(user.userId, id);
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '나가기 — 끝난 대화를 내 목록에서만 지운다' })
  leave(@CurrentUser() user: CurrentUserData, @Param('id') id: string): Promise<void> {
    return this.rooms.leave(user.userId, id);
  }

  @Post(':id/report')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '신고 — 상대는 서버가 찾는다. 대화는 끝나지 않는다' })
  report(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: RoomReportDto): Promise<void> {
    return this.rooms.report(user.userId, id, { reportType: dto.reportType, description: dto.description });
  }
}
