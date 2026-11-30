import React, { useMemo, useCallback, useEffect, useRef } from 'react';
import { TouchableHighlight, TouchableOpacity, Animated as RNAnimated } from 'react-native';
import styled from '@emotion/native';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import {
  DarkedLinearShadow,
  LinearAlign,
} from '@/presentation/components/shadow/DarkedLinearShadow';
import { formatter, TmdbImageSize } from '@/core/utils/formatter';
import PlayButtonSvg from '@assets/icons/play_button.svg';
import DarkChip from '@/presentation/components/chip/DarkChip';
import colors from '@/presentation/styles/colors';
import textStyles from '@/presentation/styles/textStyles';
import { useContentDetail } from '../../_hooks/useContentDetail';
import { useContentVideos } from '../../_provider/ContentDetailProvider';
import { LoadableImageView } from '@/presentation/components/image/LoadableImageView';
import { AppSize } from '@/presentation/utils/appSize';
import { useImageTransition } from '../../_hooks/useImageTransition';
import {
  useYouTubeVideo,
  buildYouTubeUrl,
  usePlayVideo,
  useSyncVideoMetrics,
} from '@/features/youtube';
import { useContentDetailRoute } from '../../_hooks/useContentDetailRoute';
import {
  shouldShowProgressBar,
  calculateProgressPercent,
} from '@/presentation/components/progress';

interface HeaderBackgroundProps {
  scrollY?: SharedValue<number>;
}

/**
 * 헤더 배경 이미지와 재생 버튼을 포함하는 컴포넌트
 *
 * 책임:
 * - TMDB/YouTube 배경 이미지 전환 애니메이션
 * - 재생 버튼 및 이어보기 기능
 * - 시청 진행률 표시
 * - 런타임 칩 표시
 * - 스크롤 시 배경 이미지 확대 효과
 */
export const HeaderBackground = React.memo(({ scrollY }: HeaderBackgroundProps) => {
  const { id, type } = useContentDetailRoute();
  const { data: contentInfo } = useContentDetail(Number(id), type);
  const {
    primaryVideo,
    watchProgress,
    preloadedBackdropPath,
    preloadedWatchProgress,
    switchedThumbnailUrl,
  } = useContentVideos();

  // 시청 진행률: API 응답 우선, 없으면 프리로드 데이터 사용
  const effectiveWatchProgress = watchProgress ?? preloadedWatchProgress;

  const { toggleImages, switchToSecondary, opacityValues } = useImageTransition();
  const { playVideo } = usePlayVideo();

  // YouTube 데이터 가져오기 - primaryVideo가 있을 때만 요청
  const youtubeUrl = primaryVideo ? buildYouTubeUrl(primaryVideo.id) : null;
  const { data: videoInfo, isLoading: youtubeLoading } = useYouTubeVideo(youtubeUrl ?? '');

  // YouTube 지표를 DB에 동기화 (오늘 갱신 안 됐으면)
  useSyncVideoMetrics({
    videoId: primaryVideo?.id,
    viewCount: videoInfo?.metrics.viewCount,
    likeCount: videoInfo?.metrics.likeCount,
  });

  // TMDB 배경 이미지 페이드인 애니메이션
  const tmdbOpacity = useRef(new RNAnimated.Value(0)).current;

  // YouTube 이미지 페이드인 애니메이션
  const youtubeOpacity = useRef(new RNAnimated.Value(0)).current;

  useEffect(() => {
    // 전환된 썸네일이 있는 경우: opacity 리셋 후 fade-in (1→1 방지)
    if (switchedThumbnailUrl) {
      youtubeOpacity.setValue(0);
      RNAnimated.timing(youtubeOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else if (!youtubeLoading && videoInfo?.thumbnails?.high) {
      // YouTube 썸네일 로드 완료 시 fade-in
      RNAnimated.timing(youtubeOpacity, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }).start();
    } else if (youtubeLoading) {
      youtubeOpacity.setValue(0);
    }
  }, [youtubeLoading, videoInfo?.thumbnails?.high, youtubeOpacity, switchedThumbnailUrl]);

  // 전환된 썸네일이 있으면 secondary 상태로 전환 (YouTube/썸네일이 배경에 표시)
  // switchToSecondary를 의존성에서 제외하여 switchedThumbnailUrl 변경 시에만 호출
  useEffect(() => {
    if (switchedThumbnailUrl) {
      switchToSecondary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [switchedThumbnailUrl]);

  // 위로 당길 때 백드롭 이미지 scale 증가
  const backdropAnimatedStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};

    const scale = interpolate(scrollY.value, [-200, 0], [1.2, 1], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.value, [-200, 0], [-20, 0], Extrapolation.CLAMP);

    return {
      transform: [{ scale }, { translateY }],
    };
  });

  // 썸네일 크기 계산
  const thumbnailSize = useMemo(() => {
    const height = AppSize.ratioHeight(32);
    const width = height * (16 / 9);
    return { width, height };
  }, []);

  // 이미지 URL 메모이제이션 (프리로드된 이미지 fallback 포함)
  const imageUrls = useMemo(() => {
    // API 응답 우선, 없으면 프리로드된 경로 사용
    const backdropPath = contentInfo?.backdropPath ?? preloadedBackdropPath;
    // 다른 영상 클릭 시 해당 썸네일 우선 사용
    const youtubeUrl = switchedThumbnailUrl || videoInfo?.thumbnails?.high || '';
    return {
      youtube: youtubeUrl,
      tmdb: backdropPath
        ? formatter.prefixTmdbImgUrl(backdropPath, { size: TmdbImageSize.w780 })
        : '',
    };
  }, [
    contentInfo?.backdropPath,
    preloadedBackdropPath,
    videoInfo?.thumbnails?.high,
    switchedThumbnailUrl,
  ]);

  // 콘텐츠 제목
  const contentTitle = contentInfo?.title ?? '';

  // 이어보기 가능 여부 판단 - 복잡한 조건에 명시적 이름 부여
  // API 응답(watchProgress)이 있으면 videoId 비교, 없으면(프리로드 상태) primaryVideo 존재 시 허용
  // 프리로드 데이터는 WatchHistory에서 왔으므로 해당 콘텐츠의 진행률로 간주
  const isSameVideo = watchProgress
    ? watchProgress.videoId === primaryVideo?.id
    : preloadedWatchProgress != null && primaryVideo != null;
  const hasValidProgress = shouldShowProgressBar(
    effectiveWatchProgress?.progressSeconds ?? 0,
    effectiveWatchProgress?.durationSeconds ?? 0,
  );
  const canResume = isSameVideo && hasValidProgress;

  // 재생 버튼 핸들러
  const handlePlayPress = useCallback(async () => {
    if (!primaryVideo) return;

    // 기본 파라미터
    const baseParams = {
      videoId: primaryVideo.id,
      title: contentTitle || primaryVideo.title || '',
      contentId: Number(id),
      contentType: type,
    };

    // 이어보기 가능하면 startSeconds 추가
    if (canResume && effectiveWatchProgress?.progressSeconds) {
      await playVideo({
        ...baseParams,
        startSeconds: effectiveWatchProgress.progressSeconds,
      });
    } else {
      await playVideo(baseParams);
    }
  }, [playVideo, primaryVideo, contentTitle, id, type, canResume, effectiveWatchProgress]);

  // 썸네일 클릭 핸들러
  const handleThumbnailPress = useCallback(() => {
    toggleImages();
  }, [toggleImages]);

  // UI 상태 파생 - 복잡한 조건에 명시적 이름 부여
  // 런타임: API 응답 우선, 없으면 프리로드된 durationSeconds 사용
  const effectiveRuntime = primaryVideo?.runtime ?? effectiveWatchProgress?.durationSeconds ?? 0;
  const hasRuntimeInfo = effectiveRuntime > 0;
  const showRuntimeChip = !hasValidProgress && hasRuntimeInfo;

  // 진행률 계산
  const progressPercent = calculateProgressPercent(
    effectiveWatchProgress?.progressSeconds ?? 0,
    effectiveWatchProgress?.durationSeconds ?? 0,
  );

  // 배경 영역 크기 계산 - 태블릿에서는 실제 화면 너비 사용
  const isLargeScreen = AppSize.isLargeScreen();
  const backdropWidth = isLargeScreen ? AppSize.actualScreenWidth : AppSize.screenWidth;

  return (
    <Container style={isLargeScreen ? { width: backdropWidth } : undefined}>
      <Animated.View
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
          backdropAnimatedStyle,
        ]}
      >
        <ImageWrapper>
          {/* TMDB 배경 이미지 */}
          {imageUrls.tmdb && (
            <RNAnimatedBackgroundImage
              source={{ uri: imageUrls.tmdb }}
              style={{
                opacity: RNAnimated.multiply(opacityValues.primary, tmdbOpacity),
              }}
              onLoad={() => {
                RNAnimated.timing(tmdbOpacity, {
                  toValue: 1,
                  duration: 200,
                  useNativeDriver: true,
                }).start();
              }}
            />
          )}
          {/* YouTube/전환된 썸네일 배경 이미지 */}
          {imageUrls.youtube && (
            <RNAnimatedBackgroundImage
              source={{ uri: imageUrls.youtube }}
              style={{
                opacity: RNAnimated.multiply(opacityValues.secondary, youtubeOpacity),
              }}
            />
          )}
        </ImageWrapper>

        {/* 상단 그라데이션 그림자 - 이미지와 함께 스케일됨 */}
        <GradientWrapper>
          <DarkedLinearShadow height={88} align={LinearAlign.topBottom} />
        </GradientWrapper>

        {/* 하단 그라데이션 그림자 - 이미지와 함께 스케일됨 */}
        <GradientWrapper>
          <DarkedLinearShadow height={88} align={LinearAlign.bottomTop} />
        </GradientWrapper>
      </Animated.View>

      {/* 재생 버튼 */}
      {primaryVideo && (
        <PlayButtonContainer>
          <PlayButton
            onPress={handlePlayPress}
            underlayColor="rgba(255, 255, 255, 0.02)"
            delayPressIn={100}
          >
            <PlayButtonSvg width={120} height={120} />
          </PlayButton>
          {/* 이어서 보기 텍스트 */}
          {hasValidProgress && <ResumeText>이어서 보기</ResumeText>}
        </PlayButtonContainer>
      )}

      {/* 런타임 칩 - 좌측 하단 (시청 기록 없을 때만) */}
      {showRuntimeChip && (
        <RuntimeChipContainer>
          <DarkChip content={formatter.formatRuntime(effectiveRuntime)} />
        </RuntimeChipContainer>
      )}

      {/* 시청 진행률 - 하단 전체 */}
      {primaryVideo && hasValidProgress && effectiveWatchProgress && (
        <ProgressContainer>
          <DarkChip
            content={formatter.formatRuntime(effectiveWatchProgress.progressSeconds ?? 0)}
          />
          <ProgressBarWrapper>
            <ProgressBarTrack />
            <ProgressBarFill style={{ width: `${progressPercent}%` }} />
          </ProgressBarWrapper>
        </ProgressContainer>
      )}

      {/* 비디오 썸네일 - 우측 하단 */}
      <VideoThumbnailContainer>
        <TouchableOpacity onPress={handleThumbnailPress} activeOpacity={1}>
          <ThumbnailWrapper width={thumbnailSize.width} height={thumbnailSize.height}>
            {/* TMDB 썸네일 */}
            {imageUrls.tmdb && (
              <RNAnimated.View style={{ position: 'absolute', opacity: opacityValues.secondary }}>
                <LoadableImageView
                  source={imageUrls.tmdb}
                  width={thumbnailSize.width}
                  height={thumbnailSize.height}
                  borderRadius={2}
                />
              </RNAnimated.View>
            )}
            {/* YouTube 썸네일 */}
            {imageUrls.youtube && (
              <RNAnimated.View
                style={{
                  position: 'absolute',
                  opacity: RNAnimated.multiply(opacityValues.primary, youtubeOpacity),
                }}
              >
                <LoadableImageView
                  source={imageUrls.youtube}
                  width={thumbnailSize.width}
                  height={thumbnailSize.height}
                  borderRadius={2}
                />
              </RNAnimated.View>
            )}
          </ThumbnailWrapper>
        </TouchableOpacity>
      </VideoThumbnailContainer>
    </Container>
  );
});

HeaderBackground.displayName = 'HeaderBackground';

/* Styled Components - HeaderBackground 전용 */
const Container = styled.View({
  position: 'relative',
  width: '100%',
  aspectRatio: 375 / 240,
  pointerEvents: 'box-none' as const,
});

const ImageWrapper = styled.View({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  pointerEvents: 'none' as const,
});

const GradientWrapper = styled.View({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  pointerEvents: 'none' as const,
});

const PlayButtonContainer = styled.View({
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: [{ translateX: -60 }, { translateY: -60 }],
  zIndex: 10,
  alignItems: 'center',
});

const PlayButton = styled(TouchableHighlight)({
  borderRadius: 60,
});

const ResumeText = styled.Text({
  ...textStyles.alert1,
  color: colors.white,
  position: 'absolute',
  bottom: 8,
  opacity: 0.8,
});

const RuntimeChipContainer = styled.View({
  position: 'absolute',
  bottom: AppSize.ratioHeight(12),
  left: AppSize.ratioWidth(12),
  zIndex: 11,
});

const VideoThumbnailContainer = styled.View({
  position: 'absolute',
  bottom: AppSize.ratioHeight(12),
  right: AppSize.ratioWidth(12),
  zIndex: 11,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.3,
  shadowRadius: 4,
  elevation: 5,
});

const RNAnimatedBackgroundImage = styled(RNAnimated.Image)({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  width: '100%',
  height: '100%',
});

const ThumbnailWrapper = styled.View<{ width: number; height: number }>(({ width, height }) => ({
  width,
  height,
  position: 'relative',
  overflow: 'hidden',
  borderRadius: 2,
}));

const ProgressContainer = styled.View({
  position: 'absolute',
  bottom: AppSize.ratioHeight(12),
  left: AppSize.ratioWidth(12),
  right: AppSize.ratioWidth(12) + AppSize.ratioHeight(32) * (16 / 9) + 8,
  flexDirection: 'row',
  alignItems: 'center',
  zIndex: 11,
});

const ProgressBarWrapper = styled.View({
  flex: 1,
  height: 4,
  marginLeft: 8,
  position: 'relative',
});

const ProgressBarTrack = styled.View({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  height: '100%',
  backgroundColor: 'rgba(255, 255, 255, 0.3)',
  borderRadius: 2,
});

const ProgressBarFill = styled.View({
  position: 'absolute',
  top: 0,
  left: 0,
  height: '100%',
  backgroundColor: colors.red,
  borderRadius: 2,
});
