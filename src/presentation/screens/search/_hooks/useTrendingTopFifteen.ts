import { useQuery } from '@tanstack/react-query';
import { contentApi } from '@/features/content/api';
import { TrendingContentModel } from '../_types/trendingContentModel';

const QUERY_KEY = 'recentTrendingContents';
const STALE_TIME_MS = 5 * 60 * 1000;

export function useTrendingTopFifteen() {
  return useQuery({
    queryKey: [QUERY_KEY, 'weekly-v1'],
    queryFn: async (): Promise<TrendingContentModel[]> => {
      const trendingContents = await contentApi.getWeeklyRanking('search');

      if (!trendingContents || trendingContents.length === 0) {
        return [];
      }

      return trendingContents.map((content, index) =>
        TrendingContentModel.fromContentDto(content, index + 1),
      );
    },
    staleTime: STALE_TIME_MS,
  });
}
