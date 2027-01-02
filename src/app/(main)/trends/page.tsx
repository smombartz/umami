import type { Metadata } from 'next';
import { TrendsPage } from './TrendsPage';

export default function () {
  return <TrendsPage />;
}

export const metadata: Metadata = {
  title: 'Trends',
};
