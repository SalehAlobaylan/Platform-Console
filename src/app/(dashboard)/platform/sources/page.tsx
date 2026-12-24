'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import {
    AlertCircle,
    Film,
    LayoutGrid,
    ListFilter,
    RefreshCw,
    Sparkles,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAllSources, useSourceStats, sourceKeys } from '@/hooks/use-sources';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import { isShortFormSource } from '@/lib/sources/media';
import { FleetStatRibbon } from '@/components/platform/sources/fleet/fleet-stat-ribbon';
import { SourceFleetGrid } from '@/components/platform/sources/fleet/source-fleet-grid';
import { SourceTypeChart } from '@/components/platform/sources/fleet/source-type-chart';
import { SourceOutputChart } from '@/components/platform/sources/fleet/source-output-chart';
import { FetchCadenceChart } from '@/components/platform/sources/fleet/fetch-cadence-chart';
import { SourcesManagement, type ManageTab } from '@/components/platform/sources/manage/sources-management';
import { ShortFormHub } from '@/components/platform/sources/short-form-hub';
import { MonidControlCenter } from '@/components/platform/sources/monid-control-center';

const RETURN_TO = '/platform/sources';
const PAGE_TABS = ['fleet', 'short-form', 'monid', 'manage'] as const;
type PageTab = (typeof PAGE_TABS)[number];

function readPageTab(raw: string | null): PageTab {
    return PAGE_TABS.includes(raw as PageTab) ? (raw as PageTab) : 'fleet';
}

const laneToTab = (type: string): ManageTab =>
    type === 'YOUTUBE' || type === 'PODCAST' ? 'media' : 'news';

/**
 * Sources — the ingestion command center organized into 4 focused workspaces:
 * 1. Fleet Overview (health grid & output charts)
 * 2. Short-Form (TikTok & Instagram creator roster, intake audit log, policies)
 * 3. Pulling & Monid (live Monid Mesh status, Tier 0/1/2/3 switches, adapter health)
 * 4. All Sources (News & Media source rosters)
 */
export default function SourcesPage() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const queryClient = useQueryClient();

    const [bulkBusy, setBulkBusy] = useState(false);
    const [manageTab, setManageTab] = useState<ManageTab>('news');
    const activeTab = readPageTab(searchParams.get('tab'));

    const fleet = useAllSources({ paused: bulkBusy });
    const stats = useSourceStats();
    const pullingEnv = usePullingEnvironment();

    const sources = fleet.data ?? [];
    const shortFormCount = useMemo(() => sources.filter(isShortFormSource).length, [sources]);
    const isRefreshing = fleet.isFetching || stats.isFetching || pullingEnv.isFetching;
    const lastUpdated = fleet.dataUpdatedAt ? new Date(fleet.dataUpdatedAt) : null;

    const setActiveTab = (next: PageTab) => {
        const params = new URLSearchParams(searchParams);
        if (next === 'fleet') params.delete('tab');
        else params.set('tab', next);
        if (next !== 'short-form') params.delete('sub');
        router.replace(`${pathname}${params.toString() ? `?${params}` : ''}`, { scroll: false });
    };

    const handleLaneSelect = (type: string) => {
        if (type === 'TIKTOK' || type === 'INSTAGRAM') {
            setActiveTab('short-form');
            return;
        }
        setManageTab(laneToTab(type));
        setActiveTab('manage');
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div>
                    <span className="brand-overline text-gold">Ingestion Command Center</span>
                    <h1 className="text-3xl font-bold tracking-tight">Sources</h1>
                    <p className="text-muted-foreground">
                        Monitor fleet health, manage hybrid TikTok &amp; Instagram intake, and configure external pulling providers.
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => {
                        void queryClient.invalidateQueries({ queryKey: sourceKeys.all });
                        void pullingEnv.refetch();
                    }}
                    disabled={isRefreshing}
                    aria-label="Refresh"
                >
                    <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
                </Button>
            </div>

            {fleet.isError && !fleet.data ? (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <AlertCircle className="h-7 w-7 text-destructive" />
                        <p className="text-sm text-muted-foreground">Couldn&apos;t load sources.</p>
                        <Button variant="outline" size="sm" onClick={() => fleet.refetch()} className="gap-1">
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <Tabs
                    value={activeTab}
                    onValueChange={(value) => setActiveTab(value as PageTab)}
                    className="space-y-5"
                >
                    <TabsList className="flex h-auto flex-wrap justify-start">
                        <TabsTrigger value="fleet" className="gap-1.5">
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Fleet Overview
                        </TabsTrigger>
                        <TabsTrigger value="short-form" className="gap-1.5">
                            <Film className="h-3.5 w-3.5" />
                            Short-Form Intake
                            {shortFormCount > 0 && (
                                <Badge variant="secondary" className="ml-0.5 h-4 px-1.5 text-[10px]">
                                    {shortFormCount}
                                </Badge>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="monid" className="gap-1.5">
                            <Sparkles className="h-3.5 w-3.5" />
                            Providers &amp; Pulling
                            {pullingEnv.data && (
                                <span
                                    className={`ml-0.5 inline-block h-2 w-2 rounded-full ${
                                        pullingEnv.data.monid_configured
                                            ? 'bg-emerald-500'
                                            : 'bg-amber-500'
                                    }`}
                                    aria-hidden="true"
                                />
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="manage" className="gap-1.5">
                            <ListFilter className="h-3.5 w-3.5" />
                            All Sources
                            {sources.length > 0 && (
                                <span className="text-xs text-muted-foreground">({sources.length})</span>
                            )}
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="fleet" className="space-y-6">
                        <FleetStatRibbon
                            sources={sources}
                            isLoading={fleet.isLoading}
                            lastUpdated={lastUpdated}
                            isRefreshing={isRefreshing}
                        />
                        <SourceFleetGrid
                            sources={sources}
                            isLoading={fleet.isLoading}
                            returnTo={RETURN_TO}
                            onLaneSelect={handleLaneSelect}
                        />
                        <div className="grid gap-5 lg:grid-cols-3">
                            <SourceTypeChart sources={sources} isLoading={fleet.isLoading} />
                            <SourceOutputChart stats={stats.data} isLoading={stats.isLoading} />
                            <FetchCadenceChart sources={sources} isLoading={fleet.isLoading} />
                        </div>
                    </TabsContent>

                    <TabsContent value="short-form" className="space-y-6">
                        <ShortFormHub sources={sources} isLoading={fleet.isLoading} />
                    </TabsContent>

                    <TabsContent value="monid" className="space-y-6">
                        <MonidControlCenter />
                    </TabsContent>

                    <TabsContent value="manage" className="space-y-6">
                        <SourcesManagement
                            allSources={sources}
                            isLoading={fleet.isLoading}
                            onBusyChange={setBulkBusy}
                            refetch={fleet.refetch}
                            returnTo={`${RETURN_TO}?tab=manage`}
                            value={manageTab}
                            onValueChange={setManageTab}
                        />
                    </TabsContent>
                </Tabs>
            )}
        </div>
    );
}
