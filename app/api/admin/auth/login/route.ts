import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_MAX_AGE, createAdminSessionToken, safeEqual } from '@/lib/auth';

// Next.jsに動的レンダリングを強制
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const { password } = await request.json();

    // パスワードは環境変数でのみ設定（公開リポジトリにある既定値へのフォールバックは廃止）
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      console.error('ADMIN_PASSWORD が未設定のため管理者ログインを無効化しています');
      return NextResponse.json(
        { error: '管理者ログインが設定されていません' },
        { status: 503 }
      );
    }

    if (typeof password !== 'string' || !safeEqual(password, adminPassword)) {
      // 総当たり対策として失敗時は少し待たせる
      await new Promise((r) => setTimeout(r, 1000));
      return NextResponse.json(
        { error: 'パスワードが正しくありません' },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken();
    if (!token) {
      return NextResponse.json({ error: 'サーバー設定エラー' }, { status: 503 });
    }

    // 署名付きセッションCookieを設定（24時間有効）
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: ADMIN_SESSION_MAX_AGE,
      path: '/',
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('ログインエラー:', error);
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    );
  }
}
