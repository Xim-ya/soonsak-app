/**
 * useUserManagement - 유저 관리 훅
 *
 * 무한스크롤 + 필터 + 검색 + 정렬 로직을 관리합니다.
 * 회원(profiles)과 비회원(devices) 모두 지원합니다.
 */

import { useState, useCallback, useMemo } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from '@react-navigation/native';
import {
  adminUserApi,
  type UserRoleCounts,
  type UserStatistics,
  type UserRoleFilter,
  type UserSortBy,
  type UserSearchField,
} from '@/features/admin';
import { UserManagementModel, NonMemberDeviceModel } from '../_types';

// ============================================================================
// Constants
// ============================================================================

const PAGE_SIZE = 20;
/** 검색어 최대 길이 */
const MAX_SEARCH_QUERY_LENGTH = 100;
/** 검색어 최소 길이 (검색 실행 시) */
const MIN_SEARCH_QUERY_LENGTH = 1;

const QUERY_KEYS = {
  statistics: ['adminUserStatistics'] as const,
  roleCounts: ['adminUserRoleCounts'] as const,
  users: (params: UserListQueryParams) =>
    [
      'adminUsers',
      params.role,
      params.searchQuery,
      params.searchField,
      params.sortBy,
      params.signupDateFrom,
      params.reviewFunnelNotSent,
    ] as const,
  nonMemberDevices: (sortBy: NonMemberSortBy) => ['adminNonMemberDevices', sortBy] as const,
} as const;

/**
 * 오늘 자정 ISO 문자열 반환 (UTC 기준)
 */
function getTodayStartIso(): string {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return todayStart.toISOString();
}

const DEFAULT_COUNTS: UserRoleCounts = {
  total: 0,
  user: 0,
  admin: 0,
  banned: 0,
  nonMember: 0,
};

const DEFAULT_STATISTICS: UserStatistics = {
  totalUsers: 0,
  memberCount: 0,
  nonMemberCount: 0,
  totalDau: 0,
  memberDau: 0,
  nonMemberDau: 0,
  newUsersToday: 0,
};

// ============================================================================
// Types
// ============================================================================

/** 비회원 정렬 기준 */
type NonMemberSortBy = 'createdAt' | 'updatedAt' | 'entryCount';

/** 회원 목록 쿼리 파라미터 (비회원 제외) */
type MemberRoleFilter = Exclude<UserRoleFilter, 'non_member'>;

interface UserListQueryParams {
  role: MemberRoleFilter;
  searchQuery: string | null;
  searchField: UserSearchField;
  sortBy: UserSortBy;
  signupDateFrom: string | null;
  reviewFunnelNotSent: boolean;
}

/** 통합 리스트 아이템 타입 (회원 또는 비회원) */
export type UnifiedListItem =
  | { type: 'member'; data: UserManagementModel }
  | { type: 'non_member'; data: NonMemberDeviceModel };

interface UseUserManagementReturn {
  /** 통합 리스트 (회원 + 비회원) */
  readonly items: UnifiedListItem[];
  /** 역할별 카운트 */
  readonly counts: UserRoleCounts;
  /** 대시보드 통계 */
  readonly statistics: UserStatistics;
  /** 선택된 역할 필터 */
  readonly selectedRole: UserRoleFilter;
  /** 역할 필터 변경 */
  readonly onSelectRole: (role: UserRoleFilter) => void;
  /** 검색어 */
  readonly searchQuery: string;
  /** 검색 필드 */
  readonly searchField: UserSearchField;
  /** 검색어 변경 */
  readonly onSearchChange: (query: string) => void;
  /** 검색 필드 변경 */
  readonly onSearchFieldChange: (field: UserSearchField) => void;
  /** 검색 실행 */
  readonly onSearch: () => void;
  /** 정렬 기준 */
  readonly sortBy: UserSortBy;
  /** 정렬 기준 변경 */
  readonly onSortChange: (sort: UserSortBy) => void;
  /** 오늘 가입 필터 활성화 여부 */
  readonly showTodaySignupsOnly: boolean;
  /** 오늘 가입 필터 토글 */
  readonly onTodaySignupPress: () => void;
  /** 리뷰 퍼널 미발송 필터 활성화 여부 */
  readonly showReviewFunnelNotSent: boolean;
  /** 리뷰 퍼널 미발송 필터 토글 */
  readonly onReviewFunnelNotSentPress: () => void;
  /** 로딩 중 여부 */
  readonly isLoading: boolean;
  /** 통계 로딩 중 여부 */
  readonly isStatisticsLoading: boolean;
  /** 추가 로딩 중 여부 */
  readonly isFetchingNextPage: boolean;
  /** 다음 페이지 존재 여부 */
  readonly hasNextPage: boolean;
  /** 다음 페이지 로드 */
  readonly fetchNextPage: () => void;
  /** 새로고침 */
  readonly refetch: () => void;
  /** 새로고침 중 여부 */
  readonly isRefreshing: boolean;
  /** 비회원 탭 선택 여부 */
  readonly isNonMemberSelected: boolean;
}

// ============================================================================
// Hook
// ============================================================================

export function useUserManagement(): UseUserManagementReturn {
  const queryClient = useQueryClient();

  // 필터/검색/정렬 상태
  const [selectedRole, setSelectedRole] = useState<UserRoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearchQuery, setAppliedSearchQuery] = useState<string | null>(null);
  const [searchField, setSearchField] = useState<UserSearchField>('email');
  const [sortBy, setSortBy] = useState<UserSortBy>('lastLoginAt');
  const [showTodaySignupsOnly, setShowTodaySignupsOnly] = useState(false);
  const [showReviewFunnelNotSent, setShowReviewFunnelNotSent] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // 탭 선택 상태
  const isNonMemberSelected = selectedRole === 'non_member';
  const isAllSelected = selectedRole === 'all';
  // "전체" 또는 "비회원" 탭일 때 비회원 데이터 필요
  const needsNonMemberData = isAllSelected || isNonMemberSelected;

  // 비회원용 정렬 기준 매핑
  const nonMemberSortBy: NonMemberSortBy = useMemo(() => {
    if (sortBy === 'lastLoginAt') return 'updatedAt';
    if (sortBy === 'createdAt') return 'createdAt';
    return 'entryCount';
  }, [sortBy]);

  // 회원용 쿼리 파라미터 (비회원 선택 시 'all'로 대체)
  const memberRole: MemberRoleFilter =
    selectedRole === 'non_member' ? 'all' : selectedRole;

  const memberQueryParams: UserListQueryParams = useMemo(
    () => ({
      role: memberRole,
      searchQuery: appliedSearchQuery,
      searchField,
      sortBy: showTodaySignupsOnly ? 'createdAt' : sortBy,
      signupDateFrom: showTodaySignupsOnly ? getTodayStartIso() : null,
      reviewFunnelNotSent: showReviewFunnelNotSent,
    }),
    [
      memberRole,
      appliedSearchQuery,
      searchField,
      sortBy,
      showTodaySignupsOnly,
      showReviewFunnelNotSent,
    ],
  );

  // 대시보드 통계 조회
  const { data: statistics = DEFAULT_STATISTICS, isLoading: isStatisticsLoading } = useQuery({
    queryKey: QUERY_KEYS.statistics,
    queryFn: adminUserApi.getUserStatistics,
    staleTime: 60 * 1000, // 1분
  });

  // 역할별 카운트 조회
  const { data: counts = DEFAULT_COUNTS } = useQuery({
    queryKey: QUERY_KEYS.roleCounts,
    queryFn: adminUserApi.getUserRoleCounts,
    staleTime: 30 * 1000, // 30초
  });

  // 회원 목록 무한스크롤 조회 (비회원 탭 제외하고 활성화)
  const {
    data: memberData,
    isLoading: isMemberLoading,
    isFetchingNextPage: isMemberFetchingNextPage,
    hasNextPage: memberHasNextPage = false,
    fetchNextPage: fetchMemberNextPage,
    refetch: refetchMembers,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.users(memberQueryParams),
    queryFn: ({ pageParam }) =>
      adminUserApi.getUsers({
        role: memberQueryParams.role,
        searchQuery: memberQueryParams.searchQuery,
        searchField: memberQueryParams.searchField,
        sortBy: memberQueryParams.sortBy,
        signupDateFrom: memberQueryParams.signupDateFrom,
        reviewFunnelNotSent: memberQueryParams.reviewFunnelNotSent,
        cursor: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 30 * 1000,
    enabled: !isNonMemberSelected, // 비회원 탭 제외
  });

  // 비회원 디바이스 목록 무한스크롤 조회 ("전체" 또는 "비회원" 탭일 때 활성화)
  const {
    data: nonMemberData,
    isLoading: isNonMemberLoading,
    isFetchingNextPage: isNonMemberFetchingNextPage,
    hasNextPage: nonMemberHasNextPage = false,
    fetchNextPage: fetchNonMemberNextPage,
    refetch: refetchNonMembers,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.nonMemberDevices(nonMemberSortBy),
    queryFn: ({ pageParam }) =>
      adminUserApi.getNonMemberDevices({
        sortBy: nonMemberSortBy,
        cursor: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 30 * 1000,
    enabled: needsNonMemberData, // "전체" 또는 "비회원" 탭
  });

  // 통합 리스트 아이템 생성
  const items: UnifiedListItem[] = useMemo(() => {
    if (isNonMemberSelected) {
      // 비회원만
      return (
        nonMemberData?.pages.flatMap((page) =>
          NonMemberDeviceModel.fromDtos(page.devices).map(
            (data): UnifiedListItem => ({ type: 'non_member', data }),
          ),
        ) ?? []
      );
    }

    // 회원 리스트
    const memberItems: UnifiedListItem[] =
      memberData?.pages.flatMap((page) =>
        UserManagementModel.fromDtos(page.users).map(
          (data): UnifiedListItem => ({ type: 'member', data }),
        ),
      ) ?? [];

    // "전체" 탭: 회원 + 비회원 합치기
    if (isAllSelected) {
      const nonMemberItems: UnifiedListItem[] =
        nonMemberData?.pages.flatMap((page) =>
          NonMemberDeviceModel.fromDtos(page.devices).map(
            (data): UnifiedListItem => ({ type: 'non_member', data }),
          ),
        ) ?? [];

      // 정렬 기준에 따라 정렬
      return [...memberItems, ...nonMemberItems].sort((a, b) => {
        if (sortBy === 'lastLoginAt') {
          // 회원: lastLoginAt, 비회원: updatedAt 사용
          const aDate =
            a.type === 'member' ? a.data.lastLoginAt : a.data.updatedAt;
          const bDate =
            b.type === 'member' ? b.data.lastLoginAt : b.data.updatedAt;
          // null 값은 맨 뒤로
          if (!aDate && !bDate) return 0;
          if (!aDate) return 1;
          if (!bDate) return -1;
          return new Date(bDate).getTime() - new Date(aDate).getTime();
        }
        if (sortBy === 'createdAt') {
          return (
            new Date(b.data.createdAt).getTime() -
            new Date(a.data.createdAt).getTime()
          );
        }
        // entryCount 기준 내림차순 정렬
        return b.data.entryCount - a.data.entryCount;
      });
    }

    // 특정 역할 필터 (일반/관리자/차단)
    return memberItems;
  }, [isNonMemberSelected, isAllSelected, memberData, nonMemberData, sortBy]);

  // 로딩/페이지네이션 상태 통합
  const isLoading = useMemo(() => {
    if (isNonMemberSelected) return isNonMemberLoading;
    if (isAllSelected) return isMemberLoading || isNonMemberLoading;
    return isMemberLoading;
  }, [isNonMemberSelected, isAllSelected, isMemberLoading, isNonMemberLoading]);

  const isFetchingNextPage = useMemo(() => {
    if (isNonMemberSelected) return isNonMemberFetchingNextPage;
    if (isAllSelected) return isMemberFetchingNextPage || isNonMemberFetchingNextPage;
    return isMemberFetchingNextPage;
  }, [isNonMemberSelected, isAllSelected, isMemberFetchingNextPage, isNonMemberFetchingNextPage]);

  const hasNextPage = useMemo(() => {
    if (isNonMemberSelected) return nonMemberHasNextPage;
    if (isAllSelected) return memberHasNextPage || nonMemberHasNextPage;
    return memberHasNextPage;
  }, [isNonMemberSelected, isAllSelected, memberHasNextPage, nonMemberHasNextPage]);

  // 역할 필터 변경
  const onSelectRole = useCallback((role: UserRoleFilter) => {
    setSelectedRole(role);
  }, []);

  // 검색어 변경 (입력 중) - 최대 길이 제한
  const onSearchChange = useCallback((query: string) => {
    // 최대 길이 초과 시 무시
    if (query.length > MAX_SEARCH_QUERY_LENGTH) return;
    setSearchQuery(query);
  }, []);

  // 검색 필드 변경
  const onSearchFieldChange = useCallback((field: UserSearchField) => {
    setSearchField(field);
  }, []);

  // 검색 실행
  const onSearch = useCallback(() => {
    const trimmedQuery = searchQuery.trim();
    // 빈 문자열이거나 최소 길이 미만이면 null로 설정 (전체 조회)
    if (trimmedQuery.length < MIN_SEARCH_QUERY_LENGTH) {
      setAppliedSearchQuery(null);
      return;
    }
    setAppliedSearchQuery(trimmedQuery);
  }, [searchQuery]);

  // 정렬 기준 변경
  const onSortChange = useCallback((sort: UserSortBy) => {
    setSortBy(sort);
  }, []);

  // 오늘 가입 필터 토글
  const onTodaySignupPress = useCallback(() => {
    setShowTodaySignupsOnly((prev) => !prev);
  }, []);

  // 리뷰 퍼널 미발송 필터 토글
  const onReviewFunnelNotSentPress = useCallback(() => {
    setShowReviewFunnelNotSent((prev) => !prev);
  }, []);

  // 다음 페이지 로드
  const fetchNextPage = useCallback(() => {
    if (isFetchingNextPage) return;

    if (isNonMemberSelected) {
      if (nonMemberHasNextPage) fetchNonMemberNextPage();
    } else if (isAllSelected) {
      // "전체" 탭: 두 쿼리 모두 다음 페이지 로드
      if (memberHasNextPage) fetchMemberNextPage();
      if (nonMemberHasNextPage) fetchNonMemberNextPage();
    } else {
      if (memberHasNextPage) fetchMemberNextPage();
    }
  }, [
    isFetchingNextPage,
    isNonMemberSelected,
    isAllSelected,
    memberHasNextPage,
    nonMemberHasNextPage,
    fetchNonMemberNextPage,
    fetchMemberNextPage,
  ]);

  // 새로고침 (pull-to-refresh)
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const refreshPromises: Promise<unknown>[] = [
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.statistics }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.roleCounts }),
      ];

      if (isNonMemberSelected) {
        refreshPromises.push(refetchNonMembers());
      } else if (isAllSelected) {
        refreshPromises.push(refetchMembers(), refetchNonMembers());
      } else {
        refreshPromises.push(refetchMembers());
      }

      await Promise.all(refreshPromises);
    } finally {
      setIsRefreshing(false);
    }
  }, [queryClient, isNonMemberSelected, isAllSelected, refetchMembers, refetchNonMembers]);

  // 화면 포커스 시 데이터 새로고침
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.statistics });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.roleCounts });
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      queryClient.invalidateQueries({ queryKey: ['adminNonMemberDevices'] });
    }, [queryClient]),
  );

  return {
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
    refetch: handleRefresh,
    isRefreshing,
    isNonMemberSelected,
  };
}
