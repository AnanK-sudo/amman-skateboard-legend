import { startShots } from './run.ts';

const session = await startShots();
try {
  const { page, stats } = await session.open('zone=route', 800, 600);
  const blocked = stats.blocked as string[];
  console.log(blocked.length ? blocked.join('\n') : 'all routes clear');
  await page.close();
} finally {
  await session.close();
}
