import { isQaPracticeEnabled } from '@/platform/qa-access';
import { LoginForm } from './login-form';

export default function LoginPage() {
  const qaPracticeEnabled = isQaPracticeEnabled();

  return <LoginForm qaPracticeEnabled={qaPracticeEnabled} />;
}
