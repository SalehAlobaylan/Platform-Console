import {
    parseYouTubeJsonPayload,
    parseYouTubeOpml,
    parseYouTubeSeedText,
    parseYouTubeTakeoutCsv,
} from './youtube-feed-parser';

describe('youtube-feed-parser', () => {
    const CID_A = 'UC1234567890123456789012';
    const CID_B = 'UCabcdefghijklmnopqrstuv';

    it('parses raw youtubei/v1 lockupViewModel + videoRenderer payloads and ranks podcasts first', () => {
        const raw = {
            contents: {
                items: [
                    {
                        videoRenderer: {
                            ownerText: {
                                runs: [
                                    {
                                        text: 'Channel B',
                                        navigationEndpoint: {
                                            browseEndpoint: {
                                                browseId: CID_B,
                                                canonicalBaseUrl: '/@channelB',
                                            },
                                        },
                                    },
                                ],
                            },
                        },
                    },
                    {
                        lockupViewModel: {
                            contentType: 'LOCKUP_CONTENT_TYPE_PODCAST',
                            metadata: {
                                metadataRows: [
                                    {
                                        metadataParts: [
                                            {
                                                text: {
                                                    content: 'إذاعة ثمانية',
                                                    commandRuns: [
                                                        {
                                                            onTap: {
                                                                innertubeCommand: {
                                                                    browseEndpoint: {
                                                                        browseId: CID_A,
                                                                        canonicalBaseUrl: '/@thmanyahPodcasts',
                                                                    },
                                                                },
                                                            },
                                                        },
                                                    ],
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                        },
                    },
                ],
            },
        };

        const channels = parseYouTubeJsonPayload(raw);
        expect(channels).toHaveLength(2);
        expect(channels[0]).toMatchObject({
            channel_id: CID_A,
            title: 'إذاعة ثمانية',
            handle: '@thmanyahPodcasts',
            is_podcast: true,
        });
        expect(channels[1]).toMatchObject({
            channel_id: CID_B,
            title: 'Channel B',
            handle: '@channelB',
            is_podcast: false,
        });
    });

    it('parses compact snippet JSON payloads', () => {
        const compact = {
            channels: [
                { channel_id: CID_A, title: 'Thmanyah', is_podcast: true, mention_count: 3 },
                { channel_id: 'invalid-id', title: 'Noise' },
            ],
        };
        const channels = parseYouTubeJsonPayload(compact);
        expect(channels).toHaveLength(1);
        expect(channels[0].mention_count).toBe(3);
    });

    it('parses Google Takeout subscriptions.csv', () => {
        const csv = [
            'Channel Id,Channel Url,Channel Title',
            `${CID_A},http://www.youtube.com/channel/${CID_A},"إذاعة ثمانية"`,
            `${CID_B},http://www.youtube.com/channel/${CID_B},AI Engineer`,
        ].join('\n');
        const channels = parseYouTubeTakeoutCsv(csv);
        expect(channels).toHaveLength(2);
        expect(channels.map((c) => c.title).sort()).toEqual(['AI Engineer', 'إذاعة ثمانية']);
    });

    it('parses YouTube OPML exports', () => {
        const opml = `<opml version="1.1"><body><outline text="إذاعة مختلف" title="إذاعة مختلف" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${CID_A}" /></body></opml>`;
        const channels = parseYouTubeOpml(opml);
        expect(channels).toHaveLength(1);
        expect(channels[0]).toMatchObject({ channel_id: CID_A, title: 'إذاعة مختلف' });
    });

    it('auto-detects CSV, OPML, and JSON in parseYouTubeSeedText', () => {
        const res = parseYouTubeSeedText(`Channel Id,Channel Url,Channel Title\n${CID_A},https://youtube.com/channel/${CID_A},Test`, 'subscriptions.csv');
        expect(res.format).toBe('csv');
        expect(res.channels).toHaveLength(1);
    });
});
