import re

def sanitize_cpf(value: str) -> str:
    """Remove tudo que não for dígito."""
    if value is None:
        return ""
    return re.sub(r"\D+", "", str(value))

def mask_cpf(cpf_digits: str) -> str:
    """Formata CPF 000.000.000-00 (se tiver 11 dígitos)."""
    d = sanitize_cpf(cpf_digits)
    if len(d) != 11:
        return cpf_digits
    return f"{d[0:3]}.{d[3:6]}.{d[6:9]}-{d[9:11]}"

def is_structurally_valid_cpf(value: str) -> bool:
    """Validação estrutural: tamanho 11, não repetido, dígitos verificadores corretos."""
    cpf = sanitize_cpf(value)
    if len(cpf) != 11:
        return False
    if cpf == cpf[0] * 11:
        return False

    # Primeiro dígito verificador
    sum1 = sum(int(cpf[i]) * (10 - i) for i in range(9))
    dv1 = (sum1 * 10) % 11
    dv1 = 0 if dv1 == 10 else dv1
    if dv1 != int(cpf[9]):
        return False

    # Segundo dígito verificador
    sum2 = sum(int(cpf[i]) * (11 - i) for i in range(10))
    dv2 = (sum2 * 10) % 11
    dv2 = 0 if dv2 == 10 else dv2
    if dv2 != int(cpf[10]):
        return False

    return True
