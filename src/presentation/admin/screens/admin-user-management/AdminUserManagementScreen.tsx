/**
 * AdminUserManagementScreen - 어드민 유저 관리 페이지
 *
 * 유저 통계 + 필터 탭 + 검색 + 정렬 + 무한스크롤 목록
 * 회원/비회원 모두 지원
 * 아이템 탭 시 AdminUserDetailPage로 이동 (회원만)
 */

import { useCallback } from 'react';
import { FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styled from '@emotion/native';
import { SvgXml } from 'react-native-svg';
import { BasePage } from '@/presentation/components/page';
import colors from '@/presentation/styles/colors';
import textStyles from '@/presentation/styles/textStyles';
import { routePages } from '@/presentation/navigation/constant/routePages';
import type { RootStackParamList } from '@/presentation/navigation/types';
import type { UserManagementModel } from './_types';
import {
  UserStatisticsCards,
  UserFilterTabs,
  UserSearchBar,
  UserSortSelector,
  UserManagementItem,
  NonMemberDeviceItem,
} from './_components';
import { useUserManagement, type UnifiedListItem } from './_hooks/useUserManagement';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

// FlatList 최적화 상수
const ITEM_HEIGHT = 86; // UserManagementItem의 예상 높이 (아바타 50 + padding 24 + 여백)

// 뒤로가기 아이콘 SVG (컴포넌트 외부 상수로 최적화)
const BACK_ICON_SVG = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M15 18L9 12L15 6" stroke="${colors.white}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

// FlatList contentContainerStyle 상수 (매 렌더마다 객체 재생성 방지)
const getContentContainerStyle = (bottomInset: number) => ({
  paddingBottom: bottomInset + 20,
  flexGrow: 1,
});

export default function AdminUserManagementScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();

  const {
    items,
    counts,
    statistics,
    selectedRole,
    onSelectRole,
    searchQuery,
    searchField,
    onSearchChange,
    onSearchFieldChange,
    onSearch,
    sortBy,
    onSortChange,
    showTodaySignupsOnly,
    onTodaySignupPress,
    showReviewFunnelNotSent,
    onReviewFunnelNotSentPress,
    isLoading,
    isStatisticsLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isRefreshing,
    isNonMemberSelected,
  } = useUserManagement();

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // 유저 아이템 탭 → AdminUserDetailPage로 이동 (회원만)
  const handleUserPress = useCallback(
    (user: UserManagementModel) => {
      navigation.navigate(routePages.adminUserDetail, {
        userId: user.id,
        displayName: user.displayName,
      });
    },
    [navigation],
  );

  // 무한스크롤 트리거
  const handleEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: UnifiedListItem }) => {
      if (item.type === 'non_member') {
        return <NonMemberDeviceItem device={item.data} />;
      }
      return <UserManagementItem user={item.data} onPress={handleUserPress} />;
    },
    [handleUserPress],
  );

  const keyExtractor = useCallback(
    (item: UnifiedListItem) => `${item.type}-${item.data.id}`,
    [],
  );

  // FlatList 최적화: 아이템 레이아웃 (고정 높이)
  const getItemLayout = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (_: any, index: number) => ({
      length: ITEM_HEIGHT,
      offset: ITEM_HEIGHT * index,
      index,
    }),
    [],
  );

  const renderHeader = useCallback(
    () => (
      <>
        {/* 통계 카드 */}
        <UserStatisticsCards
          statistics={statistics}
          isLoading={isStatisticsLoading}
          showTodaySignupsOnly={showTodaySignupsOnly}
          onTodaySignupPress={onTodaySignupPress}
        />

        {/* 역할 필터 탭 */}
        <UserFilterTabs
          counts={counts}
          selectedRole={selectedRole}
          onSelectRole={onSelectRole}
        />

        {/* 검색바 (비회원 탭에서는 숨김) */}
        {!isNonMemberSelected && (
          <UserSearchBar
            searchQuery={searchQuery}
            searchField={searchField}
            onSearchChange={onSearchChange}
            onSearchFieldChange={onSearchFieldChange}
            onSearch={onSearch}
          />
        )}

        {/* 정렬 선택 + 필터 칩 (비회원 탭에서는 필터 칩 숨김) */}
        <SortAndFilterContainer>
          <UserSortSelector sortBy={sortBy} onSortChange={onSortChange} />
          {!isNonMemberSelected && (
            <FilterChip
              onPress={onReviewFunnelNotSentPress}
              activeOpacity={0.7}
              isActive={showReviewFunnelNotSent}
            >
              <FilterChipText isActive={showReviewFunnelNotSent}>리뷰 유도 미발송</FilterChipText>
            </FilterChip>
          )}
        </SortAndFilterContainer>
      </>
    ),
    [
      statistics,
      isStatisticsLoading,
      showTodaySignupsOnly,
      onTodaySignupPress,
      counts,
      selectedRole,
      onSelectRole,
      isNonMemberSelected,
      searchQuery,
      searchField,
      onSearchChange,
      onSearchFieldChange,
      onSearch,
      sortBy,
      onSortChange,
      showReviewFunnelNotSent,
      onReviewFunnelNotSentPress,
    ],
  );

  const renderFooter = useCallback(() => {
    if (!isFetchingNextPage) return null;
    return (
      <FooterLoadingContainer>
        <ActivityIndicator size="small" color={colors.gray02} />
      </FooterLoadingContainer>
    );
  }, [isFetchingNextPage]);

  const renderEmpty = useCallback(() => {
    if (isLoading) return null;

    let emptyMessage = '유저가 없어요';
    if (isNonMemberSelected) {
      emptyMessage = '비회원 디바이스가 없어요';
    } else if (showTodaySignupsOnly) {
      emptyMessage = '오늘 가입한 유저가 없어요';
    } else if (showReviewFunnelNotSent) {
      emptyMessage = '리뷰 유도 미발송 유저가 없어요';
    }

    return (
      <EmptyContainer>
        <EmptyText>{emptyMessage}</EmptyText>
      </EmptyContainer>
    );
  }, [isLoading, isNonMemberSelected, showTodaySignupsOnly, showReviewFunnelNotSent]);

  return (
    <BasePage useSafeArea={false}>
      {/* 헤더 */}
      <HeaderContainer paddingTop={insets.top}>
        <BackButton onPress={handleGoBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <SvgXml xml={BACK_ICON_SVG} width={24} height={24} />
        </BackButton>
        <HeaderTitle>유저 관리</HeaderTitle>
        <HeaderSpacer />
      </HeaderContainer>

      {/* 유저 목록 */}
      {isLoading ? (
        <LoadingContainer>
          <ActivityIndicator size="large" color={colors.gray02} />
        </LoadingContainer>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          // getItemLayout은 회원만 표시할 때만 사용 (비회원/전체 탭에서는 높이가 다를 수 있음)
          {...(!isNonMemberSelected && selectedRole !== 'all' && { getItemLayout })}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.3}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refetch}
              tintColor={colors.gray02}
            />
          }
          ItemSeparatorComponent={Separator}
          removeClippedSubviews={!isNonMemberSelected && selectedRole !== 'all'}
          maxToRenderPerBatch={10}
          windowSize={10}
          initialNumToRender={15}
        />
      )}
    </BasePage>
  );
}

/* Styled Components */
const HeaderContainer = styled.View<{ paddingTop: number }>(({ paddingTop }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  paddingTop: paddingTop + 8,
  paddingBottom: 12,
  paddingHorizontal: 16,
  backgroundColor: colors.black,
}));

const BackButton = styled(TouchableOpacity)({
  padding: 4,
});

const HeaderTitle = styled.Text({
  flex: 1,
  ...textStyles.title1,
  color: colors.white,
  textAlign: 'center',
});

const HeaderSpacer = styled.View({
  width: 32,
});

const LoadingContainer = styled.View({
  flex: 1,
  justifyContent: 'center',
  alignItems: 'center',
});

const FooterLoadingContainer = styled.View({
  paddingVertical: 20,
  alignItems: 'center',
});

const EmptyContainer = styled.View({
  flex: 1,
  justifyContent: 'center',
  alignItems: 'center',
  paddingTop: 100,
});

const EmptyText = styled.Text({
  ...textStyles.body2,
  color: colors.gray03,
});

const Separator = styled.View({
  height: 1,
  backgroundColor: colors.gray05,
  marginHorizontal: 16,
});

const SortAndFilterContainer = styled.View({
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingRight: 16,
});

interface FilterChipProps {
  isActive: boolean;
}

const FilterChip = styled(TouchableOpacity)<FilterChipProps>(({ isActive }) => ({
  backgroundColor: isActive ? colors.primary : colors.gray06,
  paddingHorizontal: 12,
  paddingVertical: 6,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: isActive ? colors.primary : colors.gray05,
}));

const FilterChipText = styled.Text<FilterChipProps>(({ isActive }) => ({
  ...textStyles.alert2,
  color: isActive ? colors.white : colors.gray02,
  fontWeight: isActive ? '600' : '400',
}));
