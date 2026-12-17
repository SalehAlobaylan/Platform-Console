'use client';

import { useRouter, useSearchParams } from '@/lib/navigation';

import { SourceOnboardingStudio } from '@/components/platform/sources/wizard/source-onboarding-studio';
import { useCreateSource } from '@/hooks/use-sources';
import type { CreateSourceRequest, SourceCategory } from '@/types/platform/source';

const DEFAULT_RETURN = '/platform/media/sources';

export default function NewMediaSourcePage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const createMutation = useCreateSource();
    const from = searchParams.get('from') || DEFAULT_RETURN;

    const handleSubmit = (data: CreateSourceRequest, category?: SourceCategory) => {
        createMutation.mutate(
            { ...data, ...(category ? { category } : {}) },
            { onSuccess: () => router.push(from) }
        );
    };

    return (
        <SourceOnboardingStudio
            initialScope="media"
            backHref={from}
            onSubmit={handleSubmit}
            isSubmitting={createMutation.isPending}
        />
    );
}
