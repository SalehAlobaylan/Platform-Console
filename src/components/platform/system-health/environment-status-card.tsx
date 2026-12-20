'use client';

import { useState } from 'react';
import { Check, Copy, Database, Terminal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type {
  DatabaseMigrationHealth,
  EnvironmentHealth,
  MigrationLedgerState,
} from '@/types/platform/system-health';

function ledgerBadgeVariant(
  state: MigrationLedgerState,
  reachable: boolean
): 'secondary' | 'warning' | 'destructive' | 'outline' {
  if (!reachable) return 'outline';
  if (state === 'verified') return 'secondary';
  if (state === 'dirty' || state === 'drifted') return 'destructive';
  if (state === 'incomplete' || state === 'absent') return 'warning';
  return 'outline';
}

function ledgerLabel(state: MigrationLedgerState, reachable: boolean): string {
  if (!reachable) return 'Unreachable';
  switch (state) {
    case 'verified':
      return 'Up to date';
    case 'incomplete':
      return 'Pending migrations';
    case 'drifted':
      return 'Schema drifted';
    case 'dirty':
      return 'Dirty migration';
    case 'absent':
      return 'Not initialized';
    default:
      return 'Unknown';
  }
}

function needsMigrationAction(db: DatabaseMigrationHealth): boolean {
  return (
    db.reachable &&
    (db.ledgerState === 'incomplete' ||
      db.ledgerState === 'drifted' ||
      db.ledgerState === 'dirty' ||
      db.ledgerState === 'absent')
  );
}

export function EnvironmentStatusCard({
  environment,
}: {
  environment?: EnvironmentHealth;
}) {
  const [copied, setCopied] = useState(false);

  if (!environment) return null;

  const envArg =
    environment.name && environment.name !== 'unmanaged'
      ? environment.name
      : 'dev';
  const actionNeeded = environment.databases.some(needsMigrationAction);
  const cliCommand = actionNeeded
    ? `./scripts/migrate.sh --env ${envArg} apply`
    : `./scripts/migrate.sh --env ${envArg} status`;

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Database
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold">
                Database &amp; Environment Status
              </h2>
              <p className="text-xs text-muted-foreground">
                Live schema ledger reported directly by CMS and IAM health checks.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              env: {environment.name}
            </Badge>
            {environment.managed && (
              <Badge variant="secondary" className="text-xs">
                Managed
              </Badge>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {environment.databases.map((db) => (
            <div
              key={db.owner}
              className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">{db.displayName}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {[
                    db.migrationVersion !== undefined &&
                    db.migrationVersion !== null &&
                    db.migrationVersion !== ''
                      ? `v${db.migrationVersion}`
                      : null,
                    db.enforcementMode ? `mode: ${db.enforcementMode}` : null,
                    db.writerFenceState
                      ? `writer: ${db.writerFenceState}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No ledger metadata reported'}
                </p>
              </div>
              <Badge
                variant={ledgerBadgeVariant(db.ledgerState, db.reachable)}
                className="shrink-0"
              >
                {ledgerLabel(db.ledgerState, db.reachable)}
              </Badge>
            </div>
          ))}
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            actionNeeded
              ? 'border-warning/40 bg-warning/5'
              : 'bg-muted/30'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Terminal
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="text-muted-foreground">
              {actionNeeded
                ? 'Run migrations from terminal:'
                : 'Check migration status:'}
            </span>
            <code
              className="truncate rounded bg-background px-1.5 py-0.5 font-mono text-xs"
              dir="ltr"
            >
              {cliCommand}
            </code>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => void copyCommand()}
          >
            {copied ? (
              <>
                <Check className="me-1 h-3.5 w-3.5" />
                Copied
              </>
            ) : (
              <>
                <Copy className="me-1 h-3.5 w-3.5" />
                Copy
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
