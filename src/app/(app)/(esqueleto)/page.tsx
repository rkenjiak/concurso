import { CalendarCheck, Eye, EyeOff, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BadgeStatus } from "@/components/concurso/badge-status";
import { SugestaoStatus } from "@/components/concurso/sugestao-status";
import { ListaContagens } from "@/components/dashboard/lista-contagens";
import { ListaPrazos } from "@/components/dashboard/lista-prazos";
import { PainelEventoProvider } from "@/components/evento/painel-evento";
import { CabecalhoPagina } from "@/components/layout/cabecalho-pagina";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { mesDaData } from "@/domain/calendario";
import { hrefCalendario } from "@/domain/navegacao-calendario";
import { itensPainelDashboard } from "@/domain/painel-evento";
import { JANELA_PADRAO_DIAS, semOcultos, totalPrazos } from "@/domain/prazos";
import { ehAtivo } from "@/domain/status";
import { formatarData, formatarMes } from "@/lib/format";
import { hojeSP } from "@/lib/tz";
import { exigirUsuarioPagina } from "@/server/auth/acesso";
import { visaoAtual } from "@/server/auth/admin";
import { getDb } from "@/server/db/client";
import { listarContagens } from "@/server/queries/contagem";
import { obterDashboard } from "@/server/queries/dashboard";
import { listarPendenciasStatus } from "@/server/queries/sugestoes";

export const metadata: Metadata = { title: "Dashboard" };

function Grupo({
  titulo,
  descricao,
  vazio,
  children,
  quantidade,
}: {
  titulo: string;
  descricao?: string;
  vazio: string;
  quantidade: number;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2" aria-label={titulo}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-medium text-sm">
          {titulo} <span className="text-muted-foreground">({quantidade})</span>
        </h3>
        {descricao ? <p className="text-muted-foreground text-xs">{descricao}</p> : null}
      </div>
      {quantidade === 0 ? <p className="text-muted-foreground text-sm">{vazio}</p> : children}
    </section>
  );
}

/** `?ocultos=1` exibe também os prazos ocultos pelo usuário (#44). */
const PARAM_OCULTOS = "ocultos";

/** Provas exibidas na contagem regressiva do dashboard (#84); as demais ficam no calendário. */
const MAX_CONTAGENS = 6;

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  await connection();
  const hoje = hojeSP();
  const mostrarOcultos = (await searchParams)[PARAM_OCULTOS] === "1";
  const usuario = await exigirUsuarioPagina();
  // Admin na visão admin (#50): o início é o painel.
  if ((await visaoAtual(usuario)) === "admin") redirect("/admin");
  const usuarioId = usuario.id;
  const db = getDb();
  // O contador de não lidas fica só no sino global, calculado no layout (#78).
  const [dashboard, pendencias, contagens] = await Promise.all([
    obterDashboard(db, usuarioId, hoje),
    listarPendenciasStatus(db, usuarioId, hoje),
    listarContagens(db, usuarioId, hoje),
  ]);
  const { porStatus, totalConcursos, ocultos } = dashboard;
  const prazos = mostrarOcultos ? dashboard.prazos : semOcultos(dashboard.prazos);
  const totalExibidos = totalPrazos(prazos);
  const contagensVisiveis = contagens.slice(0, MAX_CONTAGENS);
  // Dados do painel do evento (#100, #138): os prazos exibidos mais as provas da contagem.
  const listados = [...prazos.vencidos, ...prazos.hoje, ...prazos.proximos];
  const itensPainel = itensPainelDashboard(listados, contagensVisiveis, hoje);
  // A linha só exibe o básico; o resto do evento vai ao cliente uma vez, em `itensPainel`.
  const itensContagem = contagensVisiveis.map(({ contagem, ...c }) => {
    const { id, tipo, titulo, data, hora, concluido } = contagem.evento;
    return {
      concursoId: c.concursoId,
      orgao: c.orgao,
      cargo: c.cargo,
      cor: c.cor,
      icone: c.icone,
      contagem: { ...contagem, evento: { id, tipo, titulo, data, hora, concluido } },
    };
  });
  // Primeira prova fora da lista (a 7ª): o "Ver mais" abre o calendário no mês dela (#100, D13).
  const proximaOculta = contagens[MAX_CONTAGENS];
  const mesVerMais = proximaOculta ? mesDaData(proximaOculta.contagem.evento.data) : null;
  const ativos = porStatus.filter((s) => ehAtivo(s.status)).reduce((n, s) => n + s.quantidade, 0);

  const novo = (
    <Button asChild>
      <Link href="/concursos/novo">
        <Plus aria-hidden />
        Novo concurso
      </Link>
    </Button>
  );

  if (totalConcursos === 0) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina titulo="Dashboard" descricao="O que vem a seguir nos seus concursos." />
        <Card>
          <CardContent className="space-y-4 py-10 text-center">
            <CalendarCheck className="mx-auto size-10 text-muted-foreground" aria-hidden />
            <div className="space-y-1">
              <p className="font-medium">Nenhum concurso cadastrado ainda</p>
              <p className="text-muted-foreground text-sm">
                Cadastre um concurso e adicione as datas importantes (inscrições, boleto, provas)
                para vê-las aqui.
              </p>
            </div>
            {novo}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Dashboard"
        descricao={`O que vem a seguir nos seus concursos · hoje, ${formatarData(hoje)}.`}
        acoes={novo}
      />

      {/* Pendências primeiro, em largura total (#100, D12): pedem resposta antes dos prazos. */}
      {pendencias.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pendências de status</CardTitle>
            <CardDescription>
              Eventos que chegaram ou passaram. Responda para atualizar o status; nada muda sem
              você.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendencias.map((c) => (
              <SugestaoStatus
                key={c.pendencia.chave}
                concursoId={c.id}
                chave={c.pendencia.chave}
                pergunta={c.pendencia.pergunta}
                motivo={c.pendencia.motivo}
                respostas={c.pendencia.respostas.map(({ id, rotulo, para, confirmar }) => ({
                  id,
                  rotulo,
                  para,
                  confirmar,
                }))}
                nomeConcurso={`${c.icone ? `${c.icone} ` : ""}${c.orgao} — ${c.cargo}`}
                compacta
              />
            ))}
          </CardContent>
        </Card>
      ) : null}

      <PainelEventoProvider
        itens={itensPainel}
        origem={{ de: "dashboard" }}
        className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
      >
        <Card>
          <CardHeader>
            {/* Sem sino próprio (#78): o ponto de entrada é o global (sino na lateral no desktop,
                Notificações na barra inferior no celular, #105). */}
            <CardTitle>Próximos prazos</CardTitle>
            <CardDescription>
              Eventos pendentes de concursos em andamento: vencidos, hoje e próximos{" "}
              {JANELA_PADRAO_DIAS} dias.
            </CardDescription>
            {ocultos > 0 ? (
              <CardAction className="flex flex-col items-end gap-1">
                <span className="text-muted-foreground text-xs" data-testid="contador-ocultos">
                  {ocultos} {ocultos === 1 ? "oculto" : "ocultos"}
                </span>
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={mostrarOcultos ? "/" : `/?${PARAM_OCULTOS}=1`}
                    aria-pressed={mostrarOcultos}
                  >
                    {mostrarOcultos ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    {mostrarOcultos ? "Esconder ocultos" : "Mostrar ocultos"}
                  </Link>
                </Button>
              </CardAction>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-6">
            {totalExibidos === 0 ? (
              <div className="space-y-2 py-6 text-center">
                <CalendarCheck className="mx-auto size-8 text-muted-foreground" aria-hidden />
                {ocultos > 0 ? (
                  <>
                    <p className="font-medium">Todos os prazos estão ocultos</p>
                    <p className="text-muted-foreground text-sm">
                      Use “Mostrar ocultos” para vê-los e reexibir os que voltarem a interessar.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-medium">
                      Nenhum prazo nos próximos {JANELA_PADRAO_DIAS} dias
                    </p>
                    <p className="text-muted-foreground text-sm">
                      Adicione eventos na aba “Eventos” de cada concurso para acompanhá-los aqui.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <>
                {prazos.vencidos.length > 0 ? (
                  <Grupo
                    titulo="Vencidos"
                    descricao="Prazos críticos não marcados como concluídos"
                    vazio=""
                    quantidade={prazos.vencidos.length}
                  >
                    <ListaPrazos prazos={prazos.vencidos} />
                  </Grupo>
                ) : null}
                <Grupo titulo="Hoje" vazio="Nada para hoje." quantidade={prazos.hoje.length}>
                  <ListaPrazos prazos={prazos.hoje} />
                </Grupo>
                <Grupo
                  titulo={`Próximos ${JANELA_PADRAO_DIAS} dias`}
                  vazio="Nenhum prazo nos próximos dias."
                  quantidade={prazos.proximos.length}
                >
                  <ListaPrazos prazos={prazos.proximos} />
                </Grupo>
              </>
            )}
          </CardContent>
        </Card>

        {/* min-w-0: item de grid não encolhe abaixo do conteúdo (nome do concurso truncado). */}
        <div className="flex min-w-0 flex-col gap-6">
          {contagens.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Próximas provas</CardTitle>
                <CardDescription>
                  Contagem regressiva até a próxima prova de cada concurso.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <ListaContagens itens={itensContagem} />
                {mesVerMais ? (
                  <p className="text-xs">
                    <Link
                      href={hrefCalendario(mesVerMais)}
                      className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      Ver mais {contagens.length - MAX_CONTAGENS} a partir de{" "}
                      {formatarMes(mesVerMais)}
                    </Link>
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Concursos por status</CardTitle>
              <CardDescription>
                {totalConcursos} {totalConcursos === 1 ? "concurso" : "concursos"} · {ativos} em
                andamento
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid grid-cols-2 gap-2">
                {porStatus.map(({ status, quantidade }) => (
                  <li key={status}>
                    <Link
                      href={`/concursos?status=${status}`}
                      className="flex h-full flex-col gap-2 rounded-lg border p-3 transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="font-semibold text-2xl tabular-nums">{quantidade}</span>
                      <BadgeStatus status={status} className="max-w-full truncate" />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </PainelEventoProvider>
    </div>
  );
}
