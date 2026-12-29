# Cabide num servidor próprio

Um Ubuntu 24.04 só para o Cabide: site, banco, fotos, 3D, HTTPS e backup diário. Serve para um servidor alugado (Hostinger, Hetzner) e para o gratuito da Oracle, Intel ou ARM.

Tamanho: 8 GB de memória para gerar o 3D no próprio servidor. Com menos de 7 GB o site roda, mas o 3D automático fica desligado.

## Pôr no ar

1. **Chave de acesso**, neste computador:

   ```bash
   tools/servidor/daqui.sh chave
   ```

   Cole a linha que aparecer no campo de chave SSH ao criar o servidor. Escolha **Ubuntu 24.04** e **São Paulo**.
2. **Portas**: na Oracle, libere 80 e 443 em *Networking > Virtual cloud networks > Security Lists*. Na Hostinger já vêm abertas.
3. **Instalar**. O usuário é `root` na Hostinger e na Hetzner, e `ubuntu` na Oracle:

   ```bash
   tools/servidor/daqui.sh instalar root@IP                  # sem domínio: https://1-2-3-4.sslip.io
   tools/servidor/daqui.sh instalar root@IP cabide.com.br    # com domínio já apontado para o IP
   ```

   Pode rodar de novo se cair no meio.
4. **Levar os dados** da versão que está no ar neste computador, com todas as contas dela:

   ```bash
   tools/servidor/daqui.sh levar root@IP
   ```

   O que for mudado neste computador depois disso não vai junto. Confira o site novo e só então desligue o daqui com `tools/no-ar/cabide.sh desligar`. Todo mundo precisa entrar de novo, com a mesma senha.
5. **Domínio**: no registro.br, crie registros `A` do endereço e do `www` para o IP. Depois, no servidor: `cabide dominio cabide.com.br www.cabide.com.br`.

## No dia a dia, dentro do servidor

| Comando | O que faz |
| --- | --- |
| `cabide estado` | O que está ligado, versão, disco livre e último backup |
| `cabide atualizar` | Publica o que está na `main`. Se a versão nova não subir, volta para a anterior |
| `cabide backup` | Backup agora. Todo dia, às 4h, ele roda sozinho |
| `cabide restaurar` | Lista os backups; com o ID (ou `latest`), volta para ele. Os dados atuais são guardados antes |
| `cabide backup-fora` | Liga a cópia fora do servidor (Cloudflare R2). Pede as chaves e não as mostra |
| `cabide senha fulano@exemplo.com` | Senha provisória para quem esqueceu |
| `cabide registro` | Últimas mensagens do site |

Neste computador, `tools/servidor/daqui.sh baixar root@IP` traz um backup num arquivo só.

## Bom saber

- Os backups guardam só o que mudou: ficam 7 dias, 4 semanas e 6 meses. **Enquanto `backup-fora` não estiver ligado, eles moram no mesmo servidor**, e somem se ele sumir.
- O backup de fora é cifrado. A senha está em `/etc/cabide/backup.senha`: guarde uma cópia, porque sem ela ele não abre.
- Configuração em `/etc/cabide/env`, dados em `/var/lib/cabide`, código em `/opt/cabide/codigo`.
- `MAX_PHOTOS`, em `/etc/cabide/env`, limita as fotos por conta (5.000). Depois de mudar: `systemctl restart cabide`.
- O banco só atende a própria máquina, o firewall abre SSH, 80 e 443, e a entrada por senha é desligada quando há chave.
- A Oracle pode recolher servidores gratuitos que considere parados. Use `daqui.sh baixar` ou `backup-fora`.
