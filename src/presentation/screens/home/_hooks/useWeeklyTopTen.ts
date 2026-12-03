import { useQuery } from '@tanstack/react-query';
import { contentApi } from '@/features/content/api';
import { TopTenContentModel } from '../_types/topTenContentModel.home';

const QUERY_KEY = 'weeklyTopTen';
const STALE_TIME_MS = 5 * 60 * 1000;

export function useWeeklyTopTen() {
  return useQuery({
    queryKey: [QUERY_KEY, 'weekly-v1'],
    queryFn: async (): Promise<TopTenContentModel[]> => {
      const trendingContents = await contentApi.getWeeklyRanking('home');

      if (!trendingContents || trendingContents.length === 0) {
        return [];
      }

      return trendingContents.map((content, index) =>
        TopTenContentModel.fromContentDto(content, index + 1),
      );
    },
    staleTime: STALE_TIME_MS,
  });
}
