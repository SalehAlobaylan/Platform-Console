'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Database, Loader2, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  localEnvironmentAPI,
  type EnvironmentOverview,
  type EnvironmentReport,
} from '@/lib/api/local-environments';

const copy = {
  en: {
    title: 'Environments & Database Health',
    subtitle:
      'Inspect environment status and pending migrations. Run migrations and switch environments from the CLI or wahb-ops-mcp.',
    running: 'Currently running',
    defaultFile: 'Default file',
    last: 'Last successful startup',
    environments: 'Environments',
    health: 'Database health',
    newEnv: 'New environment',
    check: 'Check now',
    checking: 'Checking…',
    none: 'None',
    unchecked: 'Not checked',
    notConfigured: 'Not configured',
    observed: 'Last checked',
    pending: 'pending migrations',
    upToDate: 'Up to date',
    select: 'Environment',
    switchCmd: 'Switch',
    migrateCmd: 'Migrate',
    newEnvTitle: 'Create a new test environment',
    newEnvBody:
      'Clone non-DB settings from an existing environment, auto-allocate a free Redis DB slot, and plug in any PostgreSQL URL:',
    newEnvBootstrap: 'Then bootstrap an empty database and switch to it:',
    offlineNote:
      'Local environment files are only readable inside a local ./start.sh session. Use ./scripts/migrate.sh or the local wahb-ops-mcp to inspect and migrate any environment (local or remote).',
    cliHint:
      'Migrations run explicitly from the terminal or wahb-ops-mcp so stale environments and any PostgreSQL provider work the same way:',
    mcpHint:
      'Stuck on a stale environment or blocking rows? Use the local wahb-ops-mcp (./scripts/wahb-ops-mcp.sh) to inspect SQL, diff environments, and run guarded remediations.',
    details: 'Technical details',
    copied: 'Copied',
    copyBtn: 'Copy',
  },
  ar: {
    title: 'البيئات وصحة قواعد البيانات',
    subtitle:
      'راقب حالة البيئات والترحيلات المعلّقة. نفّذ الترحيلات وبدّل البيئات عبر الطرفية أو wahb-ops-mcp.',
    running: 'البيئة الحالية',
    defaultFile: 'الملف الافتراضي',
    last: 'آخر تشغيل ناجح',
    environments: 'البيئات',
    health: 'صحة قواعد البيانات',
    newEnv: 'بيئة جديدة',
    check: 'افحص الآن',
    checking: 'جارٍ الفحص…',
    none: 'لا يوجد',
    unchecked: 'لم تُفحص',
    notConfigured: 'غير مُعدّة',
    observed: 'آخر فحص',
    pending: 'ترحيلات معلّقة',
    upToDate: 'محدّثة',
    select: 'البيئة',
    switchCmd: 'تبديل',
    migrateCmd: 'ترحيل',
    newEnvTitle: 'إنشاء بيئة اختبار جديدة',
    newEnvBody:
      'انسخ الإعدادات غير المتعلقة بقاعدة البيانات من بيئة حالية مع تخصيص Redis تلقائياً وإضافة أي رابط PostgreSQL:',
    newEnvBootstrap: 'ثم جهّز القاعدة الفارغة وبدّل إليها:',
    offlineNote:
      'ملفات البيئات المحلية تُقرأ فقط داخل جلسة ./start.sh محلية. استخدم ./scripts/migrate.sh أو wahb-ops-mcp لفحص وترحيل أي بيئة (محلية أو سحابية).',
    cliHint:
      'تُنفّذ الترحيلات بشكل صريح من الطرفية أو wahb-ops-mcp لتعمل بنفس الطريقة مع البيئات القديمة وأي مزوّد PostgreSQL:',
    mcpHint:
      'واجهت مشكلة في بيئة قديمة أو صفوف معيقة؟ استخدم wahb-ops-mcp المحلي (./scripts/wahb-ops-mcp.sh) لفحص SQL ومقارنة البيئات وإصلاحها بأمان.',
    details: 'التفاصيل التقنية',
    copied: 'تم النسخ',
    copyBtn: 'نسخ',
  },
};

const label = (state: string) => state.replaceAll('_', ' ');
const formatDate = (value: string) =>
  !value || value.startsWith('0001-') ? '—' : new Date(value).toLocaleString();

function CommandSnippet({
  command,
  copyLabel,
  copiedLabel,
}: {
  command: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in non-secure contexts
    }
  };
  return (
    <div className="flex items-start justify-between gap-2 rounded-sm border bg-muted p-3">
      <pre className="overflow-x-auto font-mono text-xs" dir="ltr">
        <code>{command}</code>
      </pre>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 shrink-0 px-2 text-xs"
        onClick={() => void onCopy()}
      >
        {copied ? (
          <>
            <Check className="me-1 h-3.5 w-3.5" />
            {copiedLabel}
          </>
        ) : (
          <>
            <Copy className="me-1 h-3.5 w-3.5" />
            {copyLabel}
          </>
        )}
      </Button>
    </div>
  );
}

export default function DatabaseMigrationsPage() {
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const t = copy[language];
  const [overview, setOverview] = useState<EnvironmentOverview | null>(null);
  const [selected, setSelected] = useState('');
  const [report, setReport] = useState<EnvironmentReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [tab, setTab] = useState('environments');
  const [showNewEnv, setShowNewEnv] = useState(false);

  const load = useCallback(async () => {
    try {
      const value = await localEnvironmentAPI.overview();
      setLoadError('');
      setOverview(value);
      setSelected(
        (previous) =>
          previous ||
          value.runtime?.environment ||
          value.selection.next_environment ||
          value.selection.default_environment ||
          value.profiles[0]?.id ||
          ''
      );
    } catch (reason) {
      setLoadError(
        reason instanceof Error ? reason.message : 'Local status unavailable'
      );
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 15_000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    setReport(overview?.reports[selected] || null);
    setActionError('');
  }, [selected, overview?.reports]);

  const inspect = async (envId: string) => {
    if (!envId) return;
    setBusy(true);
    setActionError('');
    try {
      const value = await localEnvironmentAPI.inspect(envId);
      setReport(value);
      await load();
    } catch (reason) {
      setActionError(
        reason instanceof Error ? reason.message : 'Inspection failed'
      );
    } finally {
      setBusy(false);
    }
  };

  const configured = (id: string) =>
    overview?.configuration?.[id]?.state === 'configured';
  const current = overview?.runtime;
  const runningLabel =
    current && ['starting', 'running', 'stopping'].includes(current.state)
      ? `${current.environment} · ${label(current.state)}`
      : current
        ? label(current.state)
        : t.none;

  const visibleError = actionError || loadError;

  return (
    <div
      className="space-y-6"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      data-testid="database-migration-cockpit"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <Database className="h-7 w-7" />
            {t.title}
          </h1>
          <p className="mt-2 max-w-3xl text-muted-foreground">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setShowNewEnv((prev) => !prev)}
          >
            {t.newEnv}
          </Button>
          <Button
            variant="outline"
            onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
            aria-label="Change language"
          >
            {language === 'en' ? 'العربية' : 'English'}
          </Button>
        </div>
      </header>

      {showNewEnv && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.newEnvTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">{t.newEnvBody}</p>
            <CommandSnippet
              command={`./scripts/env.sh new test-1 --from dev --db "postgresql://USER:PASS@HOST/DB"`}
              copyLabel={t.copyBtn}
              copiedLabel={t.copied}
            />
            <p className="text-muted-foreground">{t.newEnvBootstrap}</p>
            <CommandSnippet
              command={`./scripts/migrate.sh --env test-1 apply --bootstrap-empty &&\n./scripts/env.sh switch test-1`}
              copyLabel={t.copyBtn}
              copiedLabel={t.copied}
            />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {[
          [t.running, runningLabel],
          [t.defaultFile, overview?.selection.default_environment || '—'],
          [t.last, overview?.last_successful?.environment || t.none],
        ].map(([title, value]) => (
          <Card key={title}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">
                {title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-semibold" dir="auto">
                {value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {visibleError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-sm border border-destructive/40 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p>{visibleError}</p>
            {loadError && (
              <p className="text-xs text-muted-foreground">{t.offlineNote}</p>
            )}
          </div>
        </div>
      )}

      {busy && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          {t.checking}
        </p>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="environments">{t.environments}</TabsTrigger>
          <TabsTrigger value="health">{t.health}</TabsTrigger>
        </TabsList>

        <TabsContent value="environments" className="space-y-4">
          {overview ? (
            <div className="divide-y rounded-sm border">
              {overview.profiles.map((profile) => {
                const isConfigured = configured(profile.id);
                const latest = overview.reports[profile.id];
                return (
                  <div
                    key={profile.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div>
                      <h2 className="font-semibold" dir="ltr">
                        {profile.id}
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {!isConfigured
                          ? t.notConfigured
                          : latest
                            ? `${label(latest.state)} · ${formatDate(latest.observed_at)}`
                            : t.unchecked}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || !isConfigured}
                        onClick={() => {
                          setSelected(profile.id);
                          setTab('health');
                          void inspect(profile.id);
                        }}
                      >
                        {t.health}
                      </Button>
                      <code
                        className="rounded-sm border px-2.5 py-1.5 text-xs"
                        dir="ltr"
                      >
                        {`./scripts/env.sh switch ${profile.id}`}
                      </code>
                      <code
                        className="rounded-sm border px-2.5 py-1.5 text-xs"
                        dir="ltr"
                      >
                        {`./scripts/migrate.sh --env ${profile.id} status`}
                      </code>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="space-y-3 p-5 text-sm">
                <p className="text-muted-foreground">{t.offlineNote}</p>
                <CommandSnippet
                  command={`./scripts/migrate.sh --env dev status\n./scripts/migrate.sh --env dev apply`}
                  copyLabel={t.copyBtn}
                  copiedLabel={t.copied}
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="health" className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              {t.select}
              <select
                className="ms-3 rounded-sm border bg-background p-2"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                disabled={busy}
              >
                {overview?.profiles.map((profile) => (
                  <option
                    key={profile.id}
                    value={profile.id}
                    disabled={!configured(profile.id)}
                  >
                    {profile.id}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              disabled={!selected || busy || !configured(selected)}
              onClick={() => void inspect(selected)}
            >
              <RefreshCw className="me-2 h-4 w-4" />
              {t.check}
            </Button>
          </div>

          {selected && (
            <Card>
              <CardContent className="space-y-3 p-4 text-sm">
                <p className="text-muted-foreground">{t.cliHint}</p>
                <CommandSnippet
                  command={`./scripts/migrate.sh --env ${selected} check &&\n./scripts/migrate.sh --env ${selected} apply`}
                  copyLabel={t.copyBtn}
                  copiedLabel={t.copied}
                />
                <p className="text-xs text-muted-foreground">{t.mcpHint}</p>
              </CardContent>
            </Card>
          )}

          {report ? (
            <>
              <p className="text-sm text-muted-foreground">
                {t.observed}: {formatDate(report.observed_at)} ·{' '}
                <span dir="ltr">{report.environment}</span>
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                {report.databases.map((db) => (
                  <Card key={db.owner}>
                    <CardHeader>
                      <CardTitle className="flex justify-between gap-2 text-base">
                        <span dir="ltr">{db.owner.toUpperCase()}</span>
                        <span
                          className={
                            db.state === 'ready'
                              ? 'text-emerald-600'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {db.pending.length === 0 && db.state === 'ready'
                            ? t.upToDate
                            : label(db.state)}
                        </span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <p className="break-all font-mono text-xs" dir="ltr">
                        {db.target}
                      </p>
                      <p>
                        {db.pending.length} {t.pending}
                      </p>
                      {db.pending.length > 0 && (
                        <ul
                          className="max-h-40 space-y-1 overflow-auto rounded-sm bg-muted p-2.5 font-mono text-xs"
                          dir="ltr"
                        >
                          {db.pending.map((m) => (
                            <li key={m.file}>
                              {m.requires_destructive_flag ? '[DESTRUCTIVE] ' : ''}
                              {m.file}
                            </li>
                          ))}
                        </ul>
                      )}
                      {db.issues.map((issue) => (
                        <p key={issue} className="text-destructive" dir="auto">
                          {issue}
                        </p>
                      ))}
                      {db.warnings?.map((warning) => (
                        <p
                          key={warning}
                          dir="auto"
                          className="text-amber-700 dark:text-amber-400"
                        >
                          {warning}
                        </p>
                      ))}
                      <details>
                        <summary className="cursor-pointer text-xs text-muted-foreground">
                          {t.details}
                        </summary>
                        <pre
                          className="mt-2 max-h-64 overflow-auto rounded-sm bg-muted p-3 text-xs"
                          dir="ltr"
                        >
                          {JSON.stringify(db, null, 2)}
                        </pre>
                      </details>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          ) : (
            <p className="rounded-sm border p-5 text-sm text-muted-foreground">
              {t.unchecked}
            </p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
