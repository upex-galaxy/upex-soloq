import type { Metadata } from 'next';
import { getRuntimeBuildSha, isQaPracticeEnabled } from '@/platform/qa-access';
import { QaShell } from './_components/QaShell';

export const metadata: Metadata = {
  title: 'Guía QA · SoloQ',
  description:
    'Guía comunitaria de testabilidad para SoloQ en staging: acceso seguro, OpenAPI, DBHub, selectores data-testid y reporte en Jira SQ.',
};

export default function QaGuidePage() {
  const buildSha = getRuntimeBuildSha();
  const qaPracticeEnabled = isQaPracticeEnabled();

  return <QaShell buildSha={buildSha} qaPracticeEnabled={qaPracticeEnabled} />;
}
