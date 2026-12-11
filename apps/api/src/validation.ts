export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '')
}

export function isValidCpf(value: string): boolean {
  const cpf = normalizeCpf(value)
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false

  const calculateDigit = (digits: string, factor: number) => {
    const total = [...digits].reduce((sum, digit, index) => sum + Number(digit) * (factor - index), 0)
    const remainder = (total * 10) % 11
    return remainder === 10 ? 0 : remainder
  }

  const first = calculateDigit(cpf.slice(0, 9), 10)
  if (first !== Number(cpf[9])) return false
  const second = calculateDigit(cpf.slice(0, 10), 11)
  return second === Number(cpf[10])
}
