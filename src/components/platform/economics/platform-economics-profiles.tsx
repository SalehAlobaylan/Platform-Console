'use client';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from './economics-ui';
import {
  name,
  useEconomicsScope,
  field,
  Problem,
  Labeled,
  type Action,
} from './platform-economics-shared';
import { economicsAPI as api } from '@/lib/api/cms/platform-economics';

export function Profiles({
  onAction,
  busy,
}: {
  onAction: Action;
  busy: boolean;
}) {
  const scope = useEconomicsScope();
  const profiles = useQuery({
    queryKey: ['platform-economics', scope, 'profiles'],
    queryFn: api.profiles,
  });

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void onAction(
      () =>
        api.saveProfile({
          resource: String(f.get('resource')),
          operation: String(f.get('operation')),
          weight: Number(f.get('weight')),
          effective_from: `${f.get('from')}T00:00:00Z`,
          evidence: String(f.get('evidence')),
        }),
      'Recorded prospective measured resource profile'
    );
  }

  return (
    <Panel
      title="Resource profiles"
      description="Only measured profiles can turn request mixes into shared infrastructure estimates. New versions apply prospectively."
    >
      {profiles.isError ? (
        <Problem error={profiles.error} />
      ) : profiles.data?.profiles.length ? (
        <div className="space-y-2.5">
          {profiles.data.profiles.map((p) => (
            <div
              key={`${p.resource}:${p.operation}:${p.version}`}
              className="rounded-lg border border-border/70 bg-background/60 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">
                    {name(p.resource)}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-foreground/90">
                    {name(p.operation)}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                    weight {p.weight}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  v{p.version} from{' '}
                  <bdi dir="ltr">{p.effective_from.slice(0, 10)}</bdi>
                </span>
              </div>
              <details className="group mt-2">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                  <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                  Measurement evidence
                </summary>
                <p className="mt-2 max-w-xl rounded-md bg-muted/40 p-2.5 leading-relaxed text-muted-foreground">
                  {p.evidence}
                </p>
              </details>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No calibrated resource profiles recorded yet.
        </p>
      )}
      <details className="group mt-4 rounded-lg border border-border/70 bg-muted/20 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            Record a calibrated profile
          </span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Labeled label="Resource">
            <select name="resource" className={field}>
              {['database', 'app_compute', 'storage', 'delivery'].map((s) => (
                <option key={s} value={s}>
                  {name(s)}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Operation">
            <select name="operation" className={field}>
              {[
                'pods_page',
                'news_page',
                'search',
                'content_read',
                'transcript_read',
                'interaction',
                'upload',
                'transcription_request',
                'auth',
                'unknown',
                'processing',
                'storage',
              ].map((s) => (
                <option key={s} value={s}>
                  {name(s)}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Relative work weight">
            <Input name="weight" type="number" min={0} max={1000000} required />
          </Labeled>
          <Labeled label="Effective UTC date">
            <Input
              name="from"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              required
            />
          </Labeled>
          <div className="sm:col-span-2">
            <Labeled label="Measured workload and deployment evidence">
              <textarea
                name="evidence"
                rows={3}
                required
                minLength={10}
                maxLength={4000}
                className={field}
              />
            </Labeled>
          </div>
          <Button className="justify-self-start" disabled={busy}>
            Save prospective profile
          </Button>
        </form>
      </details>
    </Panel>
  );
}

export function ContentPreparationRules({
  onAction,
  busy,
}: {
  onAction: Action;
  busy: boolean;
}) {
  const scope = useEconomicsScope();
  const rules = useQuery({
    queryKey: ['platform-economics', scope, 'profiles'],
    queryFn: api.profiles,
  });

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void onAction(
      () =>
        api.saveContentRule({
          kind: String(f.get('kind')),
          effective_from: `${f.get('from')}T00:00:00Z`,
          allocable_bps: Math.round(Number(f.get('portion')) * 100),
          observation: String(f.get('observation')),
          evidence: String(f.get('evidence')),
        }),
      'Recorded prospective preparation allocation rule'
    );
  }

  return (
    <Panel
      title="Shared content preparation"
      description="Allocate only a defensible covered portion. Missing public consumption or unsupported artifacts stay unallocated."
    >
      {rules.data?.content_rules?.length ? (
        <div className="space-y-2.5">
          {rules.data.content_rules.map((r) => (
            <div
              key={`${r.kind}:${r.version}`}
              className="rounded-lg border border-border/70 bg-background/60 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">
                  {name(r.kind)} · {r.allocable_bps / 100}% covered ·{' '}
                  <span className="text-muted-foreground">{r.observation}</span>
                </p>
                <span className="font-mono text-[11px] text-muted-foreground">
                  v{r.version} from{' '}
                  <bdi dir="ltr">{r.effective_from.slice(0, 10)}</bdi>
                </span>
              </div>
              <details className="group mt-2">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                  <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                  Qualification evidence
                </summary>
                <p className="mt-2 rounded-md bg-muted/40 p-2.5 leading-relaxed text-muted-foreground">
                  {r.evidence}
                </p>
              </details>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No content preparation allocation rules recorded yet.
        </p>
      )}
      <details className="group mt-4 rounded-lg border border-border/70 bg-muted/20 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            Record a qualified allocation method
          </span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Labeled label="Content kind">
            <select name="kind" className={field}>
              <option value="pods">Pods base preparation</option>
              <option value="news">News base preparation</option>
            </select>
          </Labeled>
          <Labeled label="Qualified observation source">
            <select name="observation" className={field}>
              <option value="mobile">Mobile existing business signals</option>
              <option value="web_completion">
                Web completion signals (Pods only)
              </option>
            </select>
          </Labeled>
          <Labeled label="Supported covered portion (%)">
            <Input
              name="portion"
              type="number"
              min={0}
              max={100}
              step={0.01}
              defaultValue={0}
              required
            />
          </Labeled>
          <Labeled label="Effective UTC date">
            <Input
              name="from"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              required
            />
          </Labeled>
          <div className="sm:col-span-2">
            <Labeled label="Coverage / low-overhead qualification evidence">
              <textarea
                rows={3}
                className={field}
                name="evidence"
                required
                minLength={10}
                maxLength={4000}
                placeholder="Explain covered clients, public/unobserved consumption, and tracking overhead. Unsupported portions stay unallocated."
              />
            </Labeled>
          </div>
          <Button className="justify-self-start" disabled={busy}>
            Save prospective rule
          </Button>
        </form>
      </details>
    </Panel>
  );
}
