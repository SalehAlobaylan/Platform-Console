'use client';

import { useRouter, useSearchParams } from '@/lib/navigation';

import {
    SourceOnboardingStudio,
    type OnboardingScope,
} from '@/components/platform/sources/wizard/source-onboarding-studio';
import { useCreateSource } from '@/hooks/use-sources';
import type { CreateSourceRequest, SourceCategory } from '@/types/platform/source';

const DASHBOARD = '/platform/sources';

export default function NewSourcePage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const createMutation = useCreateSource();

    const categoryParam = searchParams.get('category');
    const initialScope: OnboardingScope =
        categoryParam === 'media' || categoryParam === 'short-form' ? categoryParam : 'news';
    const from = searchParams.get('from') || DASHBOARD;

    const handleSubmit = (data: CreateSourceRequest, category?: SourceCategory) => {
        createMutation.mutate(
            { ...data, ...(category ? { category } : {}) },
            {
                onSuccess: () => {
                    router.push(from);
                },
            }
        );
    };

    return (
        <SourceOnboardingStudio
            initialScope={initialScope}
            backHref={from}
            onSubmit={handleSubmit}
            isSubmitting={createMutation.isPending}
        />
    );
}
