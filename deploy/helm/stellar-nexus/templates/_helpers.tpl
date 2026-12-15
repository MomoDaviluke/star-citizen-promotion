{{- define "stellar.keys" -}}
{{- $secrets := .Values.secrets | default dict }}
{{- concat (list "DB_PASSWORD" "PG_PASSWORD" "JWT_SECRET" "MFA_ENCRYPTION_KEY") .Values.optionalKeys
    ($secrets.requiredKeys | default list) ($secrets.optionalKeys | default list) | uniq | toJson }}
{{- end }}

{{- define "stellar.pod" -}}
{{- $mode := .mode }}
{{- $job := eq $mode "migrate" }}
{{- with .root }}
automountServiceAccountToken: false
terminationGracePeriodSeconds: 35
{{- with .Values.imagePullSecrets }}
imagePullSecrets: {{ toJson . }}
{{- end }}
{{- if not $job }}
serviceAccountName: {{ .Release.Name }}
affinity:
  podAntiAffinity:
    {{- if .Values.hardAntiAffinity }}
    requiredDuringSchedulingIgnoredDuringExecution:
      - topologyKey: kubernetes.io/hostname
        labelSelector:
          matchLabels: {app: {{ .Release.Name }}-{{ $mode }}}
    {{- else }}
    preferredDuringSchedulingIgnoredDuringExecution:
      - weight: 100
        podAffinityTerm:
          topologyKey: kubernetes.io/hostname
          labelSelector:
            matchLabels: {app: {{ .Release.Name }}-{{ $mode }}}
    {{- end }}
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: ScheduleAnyway
    labelSelector:
      matchLabels: {app: {{ .Release.Name }}-{{ $mode }}}
{{- else }}
restartPolicy: Never
{{- end }}
securityContext:
  runAsNonRoot: true
  runAsUser: 1001
  runAsGroup: 1001
  fsGroup: 1001
  seccompProfile: {type: RuntimeDefault}
containers:
  - name: {{ $mode }}
    image: {{ ternary .Values.migrate.image .Values.image $job | quote }}
    imagePullPolicy: Always
    securityContext:
      runAsNonRoot: true
      runAsUser: 1001
      runAsGroup: 1001
      readOnlyRootFilesystem: true
      allowPrivilegeEscalation: false
      capabilities: {drop: ["ALL"]}
      seccompProfile: {type: RuntimeDefault}
    resources: {{ .Values.resources | toJson }}
    {{- if $job }}
    command: ["node", "dist/database/migrate.js"]
    {{- else }}
    envFrom:
      - configMapRef: {name: {{ .Release.Name }}}
    {{- end }}
    env:
      {{- if $job }}
      - {name: NODE_ENV, value: production}
      - {name: HOME, value: /tmp}
      - {name: DB_USER, value: {{ .Values.migrate.user | quote }}}
      {{- range $key := list "DB_HOST" "DB_NAME" "DB_PORT" "DB_SERVER_PUBLIC_KEY" }}
      {{- with index $.root.Values.config $key }}
      - {name: {{ $key }}, value: {{ . | quote }}}
      {{- end }}
      {{- end }}
      {{- else }}
      - {name: RUN_MODE, value: {{ $mode }}}
      {{- end }}
      {{- range $key := ternary (list "DB_PASSWORD") (include "stellar.keys" . | fromJsonArray) $job }}
      - name: {{ $key }}_FILE
        value: /run/secrets/stellar/{{ $key }}
      {{- end }}
    {{- if eq $mode "api" }}
    ports: [{name: http, containerPort: 3001}]
    startupProbe:
      httpGet: {path: /health/live, port: http}
      periodSeconds: 2
      failureThreshold: 30
    readinessProbe:
      httpGet: {path: /health/ready, port: http}
      periodSeconds: 5
      timeoutSeconds: 3
    livenessProbe:
      httpGet: {path: /health/live, port: http}
      periodSeconds: 10
      timeoutSeconds: 3
    {{- end }}
    volumeMounts:
      - {name: tmp, mountPath: /tmp}
      - {name: logs, mountPath: /app/logs}
      - {name: secrets, mountPath: /run/secrets/stellar, readOnly: true}
volumes:
  - {name: tmp, emptyDir: {sizeLimit: 128Mi}}
  - {name: logs, emptyDir: {sizeLimit: 256Mi}}
  - name: secrets
    secret:
      secretName: {{ ternary .Values.migrate.secretName .Values.secretName $job }}
      defaultMode: 288
{{- end }}
{{- end }}
