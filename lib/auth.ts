import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const ADMIN_SESSION_COOKIE = 'admin_session';
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 24; // 24時間

/**
 * セッション署名用の秘密鍵。ADMIN_SESSION_SECRET を優先し、無ければ ADMIN_PASSWORD から派生。
 * どちらも無い場合は null（=管理画面ログイン不可）。
 */
function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
  return secret ? `liberty-admin-session:${secret}` : null;
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/** 署名付き管理者セッショントークンを発行（形式: 有効期限.乱数.署名） */
export function createAdminSessionToken(): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE;
  const payload = `${exp}.${randomBytes(16).toString('base64url')}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** 管理者セッショントークンの署名と有効期限を検証 */
export function isValidAdminSessionToken(token: string | undefined | null): boolean {
  const secret = getSessionSecret();
  if (!secret || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const expected = Buffer.from(sign(`${expStr}.${nonce}`, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const exp = Number(expStr);
  return Number.isFinite(exp) && exp > Math.floor(Date.now() / 1000);
}

/** 定数時間でのパスワード比較 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHmac('sha256', 'cmp').update(a).digest();
  const hb = createHmac('sha256', 'cmp').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * 管理者認証チェック
 * セッションCookieをチェックし、認証されていない場合は401エラーを返す
 */
export async function checkAdminAuth(): Promise<NextResponse | null> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(ADMIN_SESSION_COOKIE);

    if (!isValidAdminSessionToken(session?.value)) {
      return NextResponse.json(
        { error: '認証が必要です。管理者ログインしてください。' },
        { status: 401 }
      );
    }

    // 認証成功の場合はnullを返す（エラーなし）
    return null;
  } catch (error) {
    console.error('認証チェックエラー:', error);
    return NextResponse.json(
      { error: '認証チェック中にエラーが発生しました' },
      { status: 500 }
    );
  }
}

/**
 * 企業認証チェック
 * セッションCookieをチェックし、認証されていない場合は401エラーを返す
 */
export async function checkCompanyAuth(): Promise<NextResponse | null> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('company_session');

    if (!session?.value) {
      return NextResponse.json(
        { error: '認証が必要です。企業ログインしてください。' },
        { status: 401 }
      );
    }

    // 認証成功の場合はnullを返す（エラーなし）
    return null;
  } catch (error) {
    console.error('認証チェックエラー:', error);
    return NextResponse.json(
      { error: '認証チェック中にエラーが発生しました' },
      { status: 500 }
    );
  }
}

/**
 * 企業IDを取得
 * セッションCookieから企業IDを取得
 */
export async function getCompanyIdFromSession(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('company_session');
    return session?.value || null;
  } catch (error) {
    console.error('企業ID取得エラー:', error);
    return null;
  }
}
