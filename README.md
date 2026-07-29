# Aloca3D

Controle financeiro em camadas para negócios de impressão 3D.

O Aloca3D organiza o dinheiro líquido que chegou ao negócio em oito caixas
virtuais: filamento, energia, manutenção, reserva técnica, insumos, impostos,
remuneração e caixa livre.

> O Aloca3D não é uma instituição financeira, não acessa contas bancárias e não
> movimenta dinheiro.

## Estado atual

Esta é a primeira versão local do produto. Os registros são armazenados somente
no navegador usado para o teste.

- A tela de entrada simula a futura autenticação com Google.
- O backup JSON é a forma de proteger e restaurar os dados nesta etapa.
- Firebase Authentication e Firestore serão conectados antes da versão online.

## Funcionalidades

- Dashboard responsivo com saldo total e os oito caixas.
- Entradas distribuídas entre várias categorias.
- Quantidade obrigatória de unidades produzidas.
- Retiradas com descrição obrigatória.
- Saldos negativos apresentados como valores “a recompor”.
- Correções com motivo e versão anterior preservados.
- Busca e filtros no histórico.
- Tema automático, claro e escuro.
- Exportação e restauração de backup JSON.
- Redução de movimento e navegação acessível.

## Desenvolvimento

Requisitos:

- Node.js `>=22.13.0`

Comandos:

```bash
npm install
npm run dev
npm run lint
npm test
```

O servidor local é aberto em `http://localhost:3000`.

## Tecnologia

- React 19
- TypeScript
- Next.js com Vinext/Vite
- Motion para microinterações
- Lucide para iconografia

## Próximas etapas

1. Validar o fluxo local com lançamentos reais.
2. Conectar login Google e dados privados no Firebase.
3. Aplicar regras de segurança por UID.
4. Publicar a versão online.
5. Avaliar uma PWA somente após a validação no navegador.
