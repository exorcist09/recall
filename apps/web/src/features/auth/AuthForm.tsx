'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@recall/validators';
import { RecallLogo } from '@/components/RecallLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useLogin, useRegister } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/api';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const login = useLogin();
  const registerMutation = useRegister();

  const isRegister = mode === 'register';
  const mutation = isRegister ? registerMutation : login;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput | LoginInput>({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: isRegister
      ? { name: '', email: '', password: '' }
      : { email: '', password: '' },
  });

  const onSubmit = async (values: RegisterInput | LoginInput) => {
    try {
      if (isRegister) {
        await registerMutation.mutateAsync(values as RegisterInput);
      } else {
        await login.mutateAsync(values as LoginInput);
      }
      router.push('/');
      router.refresh();
    } catch {
      // Error surfaced via mutation.error
    }
  };

  const serverError =
    mutation.error instanceof ApiClientError
      ? mutation.error.message
      : mutation.error
        ? 'Authentication failed. Please try again.'
        : null;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-2 text-center">
          <RecallLogo size="lg" centered />
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {isRegister ? 'Create your workspace' : 'Sign in to Recall'}
          </h1>
          <p className="text-sm text-muted">
            {isRegister
              ? 'Upload scanned PDFs, run OCR, and search every page.'
              : 'Access your private OCR document archive and AI assistant.'}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{isRegister ? 'Account details' : 'Credentials'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {isRegister && (
                <div className="space-y-1.5">
                  <label htmlFor="name" className="block text-sm font-medium text-ink">
                    Full name
                  </label>
                  <Input id="name" autoComplete="name" {...register('name' as never)} />
                  {'name' in errors && errors.name && (
                    <p className="text-xs text-danger" role="alert">
                      {errors.name.message}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-sm font-medium text-ink">
                  Email
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-xs text-danger" role="alert">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-sm font-medium text-ink">
                  Password
                </label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-xs text-danger" role="alert">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-500/30 bg-red-950/50 px-3 py-2 text-xs text-red-300"
                >
                  {serverError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending
                  ? isRegister
                    ? 'Creating account...'
                    : 'Signing in...'
                  : isRegister
                    ? 'Create account'
                    : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted">
          {isRegister ? 'Already have an account? ' : 'Need an account? '}
          <Link
            href={isRegister ? '/login' : '/register'}
            className="font-medium text-accent underline-offset-4 hover:underline"
          >
            {isRegister ? 'Sign in' : 'Register'}
          </Link>
        </p>
      </div>
    </main>
  );
}
