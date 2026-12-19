import { act, fireEvent, render, screen } from '@testing-library/react';
import Page from '../page';
import { localEnvironmentAPI } from '@/lib/api/local-environments';

jest.mock('@/lib/api/local-environments', () => ({
  localEnvironmentAPI: {
    overview: jest.fn(),
    inspect: jest.fn(),
  },
}));

const api = localEnvironmentAPI as jest.Mocked<typeof localEnvironmentAPI>;

const sampleReport = {
  id: 'rep-1',
  environment: 'dev',
  config_revision: 'rev-1',
  observed_at: '2026-12-19T12:00:00Z',
  state: 'needs_preparation',
  databases: [
    {
      owner: 'cms',
      state: 'upgrade_available',
      ledger: 'incomplete',
      target: 'ep-frosty.us-east-2.aws.neon.tech/neondb',
      pending: [
        {
          owner: 'cms',
          file: '20261216070000_example.sql',
          checksum: 'a'.repeat(64),
          class: 'review_required',
          effects: 'Apply 20261216070000_example.sql',
          requires_destructive_flag: false,
        },
      ],
      issues: [],
      missing: [],
      identity: { id: '', epoch: 0, fence: 'absent', fence_epoch: 0, owner_state: 'absent' },
      schema_digest: 'digest',
      dirty: false,
      version: 0,
      empty: false,
    },
  ],
  resources: [],
  build_digest: 'build',
  digest: 'digest',
};

const overview = {
  profiles: [
    {
      id: 'stable',
      purpose: 'Retained development data',
      preservation: 'preserve',
      cms_database_id: '',
      iam_database_id: '',
    },
    {
      id: 'dev',
      purpose: 'Development environment',
      preservation: 'preserve',
      cms_database_id: '',
      iam_database_id: '',
    },
  ],
  selection: {
    schema_version: 1,
    revision: 0,
    default_environment: 'stable',
    updated_at: '2026-12-19T10:00:00Z',
    updated_by: '',
  },
  runtime: { id: 'launch-1', environment: 'stable', state: 'running' },
  last_successful: { environment: 'stable' },
  reports: { dev: sampleReport },
  configuration: {
    stable: { state: 'configured', detail: 'Settings complete' },
    dev: { state: 'configured', detail: 'Settings complete' },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  api.overview.mockResolvedValue(overview as never);
});

afterEach(() => jest.useRealTimers());

it('lists environments with unified switch and migrate commands and no relocation tab', async () => {
  render(<Page />);
  await screen.findByText('stable · running');
  expect(screen.getByText('./scripts/env.sh switch dev')).toBeInTheDocument();
  expect(
    screen.getByText('./scripts/migrate.sh --env dev status')
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('tab', { name: 'Advanced relocation' })
  ).not.toBeInTheDocument();
});

it('shows new environment creation commands when New environment is toggled', async () => {
  render(<Page />);
  await screen.findByText('stable · running');
  fireEvent.click(screen.getByRole('button', { name: 'New environment' }));
  expect(
    screen.getByText(/\.\/scripts\/env\.sh new test-1 --from dev/)
  ).toBeInTheDocument();
  expect(
    screen.getByText(/\.\/scripts\/migrate\.sh --env test-1 apply --bootstrap-empty/)
  ).toBeInTheDocument();
});

it('inspects database health and shows pending migrations with unified CLI command', async () => {
  api.inspect.mockResolvedValue(sampleReport as never);
  render(<Page />);
  await screen.findByText('stable · running');
  const healthButtons = screen.getAllByRole('button', {
    name: 'Database health',
  });
  fireEvent.click(healthButtons[1]);
  expect(
    await screen.findByText('20261216070000_example.sql')
  ).toBeInTheDocument();
  expect(
    screen.getByText(/\.\/scripts\/migrate\.sh --env dev check/)
  ).toBeInTheDocument();
  expect(api.inspect).toHaveBeenCalledWith('dev');
});

it('clears a previous loading error after a successful status poll', async () => {
  jest.useFakeTimers();
  api.overview.mockRejectedValueOnce(new Error('Coordinator unavailable'));
  render(<Page />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Coordinator unavailable'
  );
  await act(async () => {
    jest.advanceTimersByTime(15_000);
  });
  await screen.findByText('stable · running');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
