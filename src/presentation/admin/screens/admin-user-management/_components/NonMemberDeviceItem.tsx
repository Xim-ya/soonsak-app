/**
 * NonMemberDeviceItem - 비회원 디바이스 아이템
 *
 * 비회원(비로그인) 디바이스 정보를 표시
 */

import { memo, useMemo } from 'react';
import { View, TouchableOpacity } from 'react-native';
import styled from '@emotion/native';
import { SvgXml } from 'react-native-svg';
import Gap from '@/presentation/components/view/Gap';
import colors from '@/presentation/styles/colors';
import textStyles from '@/presentation/styles/textStyles';
import { AppSize } from '@/presentation/utils/appSize';
import type { NonMemberDeviceModel } from '../_types';
import { formatDate } from '@/features/admin';

const AVATAR_SIZE = AppSize.ratioWidth(50);

// 디바이스 아이콘 SVG
const DEVICE_ICON_SVG = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M12 18H12.01M7 21H17C18.1046 21 19 20.1046 19 19V5C19 3.89543 18.1046 3 17 3H7C5.89543 3 5 3.89543 5 5V19C5 20.1046 5.89543 21 7 21Z" stroke="${colors.gray03}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

// 플랫폼 아이콘 (iOS/Android)
const IOS_ICON_SVG = `
<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M12.152 6.896C11.71 6.896 11.108 6.624 10.506 6.624C9.022 6.624 7.538 7.624 7.538 9.624C7.538 12.624 10.506 15.376 12.152 15.376C12.594 15.376 13.196 15.104 13.798 15.104C15.282 15.104 16.462 14.104 16.462 12.104C16.462 9.104 13.798 6.896 12.152 6.896Z" fill="${colors.gray03}"/>
<path d="M12.152 3C13.152 3 14.152 3.5 14.652 4C15.152 4.5 15.402 5.25 15.402 6C15.402 6.5 15.152 7 14.652 7.5C14.152 8 13.402 8.25 12.652 8.25C11.652 8.25 10.902 7.75 10.402 7.25C9.902 6.75 9.652 6 9.652 5.25C9.652 4.25 10.152 3.5 10.652 3C11.152 2.5 11.652 3 12.152 3Z" fill="${colors.gray03}"/>
</svg>
`;

const ANDROID_ICON_SVG = `
<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M5 16V10C5 8.4087 5.63214 6.88258 6.75736 5.75736C7.88258 4.63214 9.4087 4 11 4H13C14.5913 4 16.1174 4.63214 17.2426 5.75736C18.3679 6.88258 19 8.4087 19 10V16C19 17.5913 18.3679 19.1174 17.2426 20.2426C16.1174 21.3679 14.5913 22 13 22H11C9.4087 22 7.88258 21.3679 6.75736 20.2426C5.63214 19.1174 5 17.5913 5 16Z" stroke="${colors.gray03}" stroke-width="2"/>
<path d="M8 2L10 4M16 2L14 4M9 10H9.01M15 10H15.01" stroke="${colors.gray03}" stroke-width="2" stroke-linecap="round"/>
</svg>
`;

interface NonMemberDeviceItemProps {
  readonly device: NonMemberDeviceModel;
}

export const NonMemberDeviceItem = memo(
  function NonMemberDeviceItem({ device }: NonMemberDeviceItemProps) {
    // 포맷팅 값 메모이제이션
    const formattedCreatedAt = useMemo(() => formatDate(device.createdAt), [device.createdAt]);
    const formattedUpdatedAt = useMemo(() => formatDate(device.updatedAt), [device.updatedAt]);
    const platformIcon = device.platform === 'ios' ? IOS_ICON_SVG : ANDROID_ICON_SVG;
    const platformLabel = device.platform === 'ios' ? 'iOS' : 'Android';
    const truncatedDeviceId = useMemo(() => {
      // device_id가 길면 앞 8자리만 표시
      if (device.deviceId.length > 16) {
        return `${device.deviceId.slice(0, 8)}...`;
      }
      return device.deviceId;
    }, [device.deviceId]);

    return (
      <Container activeOpacity={1}>
        {/* 디바이스 아이콘 */}
        <IconContainer>
          <SvgXml xml={DEVICE_ICON_SVG} width={24} height={24} />
        </IconContainer>

        <Gap size={12} />

        {/* 정보 */}
        <InfoContainer>
          <NameRow>
            <DeviceId numberOfLines={1}>{truncatedDeviceId}</DeviceId>
            <PlatformBadge>
              <SvgXml xml={platformIcon} width={12} height={12} />
              <Gap size={4} />
              <PlatformText>{platformLabel}</PlatformText>
            </PlatformBadge>
          </NameRow>
          <Gap size={4} />
          <MetaRow>
            <MetaText>첫 접속: {formattedCreatedAt}</MetaText>
            <MetaDot />
            <MetaText>마지막: {formattedUpdatedAt}</MetaText>
          </MetaRow>
          <Gap size={2} />
          <MetaRow>
            <MetaText>방문: {device.entryCount}회</MetaText>
          </MetaRow>
        </InfoContainer>
      </Container>
    );
  },
  // props 비교 최적화
  (prevProps, nextProps) => prevProps.device.id === nextProps.device.id,
);

/* Styled Components */
const Container = styled(TouchableOpacity)({
  flexDirection: 'row',
  alignItems: 'center',
  paddingHorizontal: 16,
  paddingVertical: 12,
  backgroundColor: colors.black,
});

const IconContainer = styled(View)({
  width: AVATAR_SIZE,
  height: AVATAR_SIZE,
  borderRadius: AVATAR_SIZE / 2,
  backgroundColor: colors.gray05,
  justifyContent: 'center',
  alignItems: 'center',
});

const InfoContainer = styled(View)({
  flex: 1,
  justifyContent: 'center',
});

const NameRow = styled(View)({
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
});

const DeviceId = styled.Text({
  ...textStyles.title3,
  color: colors.white,
  flex: 1,
  fontFamily: 'monospace',
});

const PlatformBadge = styled(View)({
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: `${colors.gray03}20`,
  paddingHorizontal: 8,
  paddingVertical: 2,
  borderRadius: 4,
});

const PlatformText = styled.Text({
  ...textStyles.alert2,
  color: colors.gray03,
  fontSize: 10,
  fontWeight: '600',
});

const MetaRow = styled(View)({
  flexDirection: 'row',
  alignItems: 'center',
});

const MetaText = styled.Text({
  ...textStyles.alert2,
  color: colors.gray03,
});

const MetaDot = styled(View)({
  width: 3,
  height: 3,
  borderRadius: 1.5,
  backgroundColor: colors.gray04,
  marginHorizontal: 6,
});
