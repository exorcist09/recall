'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@recall/validators';
import { RecallLogo } from '@/components/RecallLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogin, useRegister } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/api';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const login = useLogin();
  const registerMutation = useRegister();
  const [showPassword, setShowPassword] = useState(false);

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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-accent/15 blur-[120px]"
      />

      <div className="relative z-10 mx-auto w-full max-w-sm space-y-6">
        <div className="space-y-3 text-center">
          <RecallLogo size="lg" centered />
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {isRegister ? 'Create your workspace' : 'Welcome back'}
            </h1>
            <p className="text-sm text-muted">
              {isRegister
                ? 'Upload scanned or handwritten PDFs and search every page.'
                : 'Sign in to access your OCR archive and AI research assistant.'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface/90 p-7 shadow-2xl shadow-black/60 backdrop-blur">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            {isRegister && (
              <div className="space-y-2">
                <label htmlFor="name" className="block text-xs font-medium text-ink">
                  Full name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="name"
                    autoComplete="name"
                    placeholder="Adarsh Verma"
                    className="h-11 bg-canvas pl-9"
                    disabled={mutation.isPending}
                    {...register('name' as never)}
                  />
                </div>
                {'name' in errors && errors.name && (
                  <p className="text-xs text-danger" role="alert">
                    {errors.name.message}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="email" className="block text-xs font-medium text-ink">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-11 bg-canvas pl-9"
                  disabled={mutation.isPending}
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-danger" role="alert">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-xs font-medium text-ink">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
                  className="h-11 bg-canvas pl-9 pr-10"
                  disabled={mutation.isPending}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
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

            <Button type="submit" className="h-11 w-full font-medium" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isRegister ? 'Creating account...' : 'Signing in...'}
                </>
              ) : (
                <>
                  {isRegister ? 'Create account' : 'Sign in'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </div>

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
