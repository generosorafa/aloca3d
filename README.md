# Aloca3D

Controle financeiro em camadas para negócios de impressão 3D.

O Aloca3D organiza o dinheiro líquido que chegou ao negócio em oito caixas
virtuais: filamento, energia, manutenção, reserva técnica, insumos, impostos,
remuneração e caixa livre.

> O Aloca3D não é uma instituição financeira, não acessa contas bancárias e não
> movimenta dinheiro.

## Estado atual

O MVP possui dois modos:

- **Local:** funciona sem credenciais, guarda os registros no navegador e deixa
  todo o fluxo disponível para desenvolvimento.
- **Online:** quando as variáveis Firebase estão configuradas, usa login Google
  e mantém uma coleção privada de movimentações por UID no Firestore.

Se a conta online estiver vazia e existirem dados locais, o aplicativo oferece
uma migração explícita. Nada é enviado sem o clique do usuário.

## Funcionalidades

- Dashboard responsivo com saldo total e os oito caixas.
- Entradas distribuídas entre várias categorias.
- Quantidade obrigatória de unidades produzidas.
- Retiradas com descrição obrigatória.
- Saldos negativos apresentados como valores “a recompor”.
- Correções com motivo e versão anterior preservados.
- Busca e filtros no histórico.
- Tema automático, claro e escuro.
- Login Google e dados privados por usuário.
- Exportação e restauração de backup JSON.
- Redução de movimento e navegação acessível.

## Desenvolvimento

Requisito: Node.js `>=22.13.0`.

```bash
npm install
npm run dev
npm run lint
npm test
```

O servidor local é aberto em `http://localhost:3000`.

Sem um arquivo `.env.local`, o projeto entra automaticamente na prévia local.

## Configuração Firebase

1. Crie um projeto no Firebase no plano gratuito Spark.
2. Adicione um aplicativo Web.
3. Ative **Authentication → Google**.
4. Crie o banco **Cloud Firestore**.
5. Copie `.env.example` para `.env.local` e preencha os identificadores
   fornecidos pelo Firebase.
6. Faça login no Aloca3D uma vez. A tela protegida mostrará o UID da conta.
7. Substitua `REPLACE_WITH_OWNER_UID` em `firestore.rules` pelo UID exato.
8. Publique as regras e o Hosting:

```bash
npm run build
npx firebase-tools deploy --only firestore:rules,hosting
```

Os identificadores `NEXT_PUBLIC_FIREBASE_*` são públicos por definição. A
proteção depende do login e das regras do Firestore. Nunca coloque chaves
administrativas ou contas de serviço no frontend.

## Arquitetura

- React 19 + TypeScript.
- Next.js compatível com Vinext/Vite.
- Firebase Authentication e Cloud Firestore.
- Firebase Hosting clássico, com exportação estática para `dist/client`.
- Motion para microinterações respeitando redução de movimento.
- Lucide para iconografia.
- Dados monetários armazenados em centavos inteiros.

Cada movimentação fica em:

```text
users/{uid}/transactions/{transactionId}
```

As regras exigem que o UID autenticado coincida com o dono do caminho e com a
conta proprietária autorizada. Entradas aceitam apenas valores não negativos;
retiradas, apenas valores não positivos. O restante do banco é negado por
padrão.

## Segurança e privacidade

- Nenhum acesso bancário.
- Nenhuma chave secreta no cliente.
- Autorização efetiva no Firestore, não apenas na interface.
- Backups JSON somente por ação explícita.
- Migração local para nuvem somente por confirmação.
- Cabeçalhos de segurança no Hosting.
- Auditoria de dependências de produção mantida separada das ferramentas de
  desenvolvimento.

Antes de abrir cadastro para terceiros, ainda serão necessários política de
privacidade, termos de uso, fluxo de exclusão/exportação e revisão jurídica de
LGPD. Antes de cobrar assinatura, também é recomendada validação do
enquadramento e emissão fiscal com contador.

## Próximas etapas do produto

1. Testar 30 dias com lançamentos reais.
2. Medir ativação: primeira entrada concluída e retorno semanal.
3. Revisar feedback, erros e clareza dos oito caixas.
4. Criar contas multiusuário e assinatura somente após validação.
5. Avaliar PWA depois de comprovar uso recorrente no navegador.
