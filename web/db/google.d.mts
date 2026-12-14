export function googleClientId(): string;
export function verifyGoogleToken(jwt: unknown, clientId?: string): Promise<{ sub: string; email: string; name: string; picture: string | null }>;
