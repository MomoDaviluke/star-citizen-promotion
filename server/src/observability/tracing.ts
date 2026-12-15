import { routeLabel } from '../middleware/routeLabel.js'
import { context, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, type Attributes } from '@opentelemetry/api'
import type { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import type { RequestHandler } from 'express'

let provider: NodeTracerProvider | undefined

export async function initTracing(options: { endpoint?: string; serviceName?: string } = {}) {
  const endpoint = options.endpoint ?? process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()
  if (!endpoint || provider) return
  try {
    const { NodeTracerProvider, BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler } =
      await import('@opentelemetry/sdk-trace-node')
    const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http')
    const { resourceFromAttributes } = await import('@opentelemetry/resources')
    const url = new URL(endpoint)
    const path = url.pathname.replace(/\/+$/, '')
    url.pathname = path.endsWith('/v1/traces') ? path : path + '/v1/traces'
    const ratio = Number(process.env.OTEL_TRACES_SAMPLER_ARG?.trim() || 1)
    const service = process.env.OTEL_SERVICE_NAME || options.serviceName || 'star-citizen-api'
    provider = new NodeTracerProvider({
      resource: resourceFromAttributes({ 'service.name': service }),
      sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(ratio >= 0 && ratio <= 1 ? ratio : 1) }),
      spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: url.href, timeoutMillis: 5000 }))]
    })
    provider.register()
  } catch {
    process.stderr.write('OTLP 初始化失败，继续运行服务\n')
  }
}

export async function shutdownTracing() {
  if (!provider) return
  const current = provider
  provider = undefined
  try {
    await current.shutdown() // BatchSpanProcessor drains its queue before closing the exporter.
  } finally {
    trace.disable()
    context.disable()
    propagation.disable()
  }
}

export function getTraceContext(): { traceId?: string; spanId?: string } {
  const active = provider && trace.getActiveSpan()?.spanContext()
  return active ? { traceId: active.traceId, spanId: active.spanId } : {}
}

export function withSpan<T>(name: string, attributes: Attributes | (() => Attributes), fn: () => Promise<T>): Promise<T> {
  if (!provider) return fn()
  return provider.getTracer('stellar').startActiveSpan(name, { kind: SpanKind.CLIENT,
    attributes: typeof attributes === 'function' ? attributes() : attributes }, async span => {
    try {
      return await fn()
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR })
      throw error
    } finally {
      span.end()
    }
  })
}

export const tracingMiddleware: RequestHandler = (req, res, next) => {
  if (!provider) return next()
  const tracer = provider.getTracer('stellar')
  const parent = propagation.extract(ROOT_CONTEXT, req.headers)
  tracer.startActiveSpan('HTTP ' + req.method, { kind: SpanKind.SERVER,
    attributes: { 'http.request.method': req.method } }, parent, http => {
    tracer.startActiveSpan('Express', express => {
      const finish = () => {
        res.off('finish', finish)
        res.off('close', finish)
        const route = routeLabel(req)
        if (route !== 'unmatched') http.setAttribute('http.route', route)
        http.setAttribute('http.response.status_code', res.statusCode)
        if (res.statusCode >= 500 || !res.writableFinished) http.setStatus({ code: SpanStatusCode.ERROR })
        express.end()
        http.end()
      }
      res.once('finish', finish)
      res.once('close', finish)
      next()
    })
  })
}
