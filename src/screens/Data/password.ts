export const MIN_PASSWORD = 8

export const passwordReady = (password: string, repeat: string) => password.length >= MIN_PASSWORD && password === repeat
