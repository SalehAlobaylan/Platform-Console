import { parseShortFormPayload } from '@/components/platform/sources/short-form-feed-parser';

const P = 'https' + '://';
const TT = P + 'www.' + 'tiktok.com';
const IG = P + 'www.' + 'instagram.com';
const IMG = P + 'cdn.' + 'example.test';

describe('short-form-feed-parser', () => {
    it('parses TikTok /api/favorite/item_list/ JSON with author stats and sample video metadata', () => {
        const raw = JSON.stringify({
            cursor: '0',
            hasMore: true,
            itemList: [
                {
                    id: '760123456',
                    desc: 'تحليل منظومات الدفاع الجوي الحديثة',
                    createTime: 1798056000,
                    author: {
                        uniqueId: 'elma3refa_online',
                        nickname: 'المعرفة العسكرية - محمد غلاب',
                        avatarLarger: `${IMG}/avatar.jpg`,
                    },
                    authorStats: { followerCount: 52600 },
                    stats: { playCount: 84000, diggCount: 4100, commentCount: 210, shareCount: 350 },
                    video: { duration: 92, originCover: `${IMG}/cover.jpg` },
                },
            ],
        });

        const parsed = parseShortFormPayload(raw);
        expect(parsed.detectedFormat).toBe('TikTok API (itemList)');
        expect(parsed.creators).toHaveLength(1);
        expect(parsed.creators[0]?.handle).toBe('elma3refa_online');
        expect(parsed.creators[0]?.followers).toBe(52600);
        expect(parsed.creators[0]?.samplePosts).toHaveLength(1);
        expect(parsed.creators[0]?.samplePosts?.[0]?.durationSec).toBe(92);
        expect(parsed.creators[0]?.samplePosts?.[0]?.coverImageUrl).toBe(`${IMG}/cover.jpg`);
    });

    it('parses TikTok /webcast/feed/ JSON and Instagram following export JSON', () => {
        const webcast = parseShortFormPayload(
            JSON.stringify({
                status_code: 0,
                data: [
                    {
                        type: 2,
                        data: {
                            owner: {
                                display_id: 'live_host_1',
                                nickname: 'Live Host',
                                follow_info: { follower_count: 14500 },
                                avatar_medium: { url_list: [`${IMG}/live.jpg`] },
                            },
                        },
                    },
                ],
            }),
        );
        expect(webcast.detectedFormat).toBe('TikTok Webcast Feed');
        expect(webcast.creators[0]?.handle).toBe('live_host_1');

        const igExport = parseShortFormPayload(
            JSON.stringify({
                relationships_following: [
                    { string_list_data: [{ value: 'arab_defense_news' }] },
                ],
            }),
        );
        expect(igExport.detectedFormat).toBe('Instagram Data Export');
        expect(igExport.creators[0]?.platform).toBe('INSTAGRAM');
        expect(igExport.creators[0]?.handle).toBe('arab_defense_news');
    });

    it('parses raw mixed TikTok & Instagram URLs and handles', () => {
        const parsed = parseShortFormPayload(
            `${TT}/@creator_one/video/999\n${IG}/creator_two/reel/ABC/\nig:@creator_three\n@creator_four`,
        );
        expect(parsed.creators.map((c) => `${c.platform}:${c.handle}`)).toEqual([
            'TIKTOK:creator_one',
            'INSTAGRAM:creator_two',
            'INSTAGRAM:creator_three',
            'TIKTOK:creator_four',
        ]);
    });
});
