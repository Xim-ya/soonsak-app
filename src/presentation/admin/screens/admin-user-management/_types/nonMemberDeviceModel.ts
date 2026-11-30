/**
 * NonMemberDeviceModel - 비회원 디바이스 모델
 *
 * 비회원(비로그인) 디바이스 정보 데이터 모델
 * Feature layer의 DTO를 Presentation layer의 Model로 변환
 */

import type { NonMemberDeviceItem as NonMemberDeviceItemDto } from '@/features/admin';

/**
 * 비회원 디바이스 모델
 */
export interface NonMemberDeviceModel {
  /** 디바이스 ID (UUID) */
  readonly id: string;
  /** 디바이스 식별자 */
  readonly deviceId: string;
  /** 플랫폼 */
  readonly platform: 'ios' | 'android';
  /** 앱 방문 횟수 */
  readonly entryCount: number;
  /** 최초 접속일 */
  readonly createdAt: string;
  /** 마지막 접속일 */
  readonly updatedAt: string;
}

/* eslint-disable @typescript-eslint/no-namespace */
export namespace NonMemberDeviceModel {
  /**
   * Feature DTO를 Presentation Model로 변환
   */
  export function fromDto(dto: NonMemberDeviceItemDto): NonMemberDeviceModel {
    return {
      id: dto.id,
      deviceId: dto.deviceId,
      platform: dto.platform,
      entryCount: dto.entryCount,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    };
  }

  /**
   * 여러 DTO를 한 번에 변환
   */
  export function fromDtos(dtos: NonMemberDeviceItemDto[]): NonMemberDeviceModel[] {
    return dtos.map(fromDto);
  }
}
