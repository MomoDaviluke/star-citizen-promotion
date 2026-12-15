// Generated from docs/openapi.json by npm run types:generate. Do not edit.

export type ApiSuccess<T> = Success & { data: T }

export type ApiResponse<T> = ApiSuccess<T> | Error

export type Success = {
  "success": true
  "message"?: string
}

export type Error = {
  "success"?: false
  "error": string
  "errors"?: Array<Record<string, unknown>> | null
  "code"?: string
  "timestamp"?: string
}

export type Live = {
  "status": "ok"
}

export type Ready = {
  "status": "ok" | "not ready"
  "checks"?: Record<string, unknown>
}

export type Health = {
  "status": "ok" | "degraded"
  "timestamp": string
  "uptime"?: number
  "checks"?: Record<string, unknown>
}

export type Register = {
  "username": string
  "email": string
  "password": string
}

export type Login = {
  "email": string
  "password": string
  "totpCode"?: string
}

export type Auth = {
  "success": true
  "message"?: string
  "data": {
    "user": {
      "id": string
      "username": string
      "email": string
      "role": string
      "avatar"?: string | null
      "mfaEnabled": boolean
      "permissions": Array<string>
      "created_at"?: string
    }
  }
}

export type User = {
  "success": true
  "message"?: string
  "data": {
    "id": string
    "username": string
    "email": string
    "role": string
    "avatar"?: string | null
    "mfaEnabled": boolean
    "permissions": Array<string>
    "created_at"?: string
  }
}

export type Profile = {
  "username"?: string
  "avatar"?: string | null
}

export type Password = {
  "currentPassword": string
  "newPassword": string
}

export type Forgot = {
  "email": string
}

export type Reset = {
    "password": string
  } | {
    "newPassword": string
  }

export type Refreshed = {
  "success": true
  "message"?: string
  "data": {
    "refreshed": true
  }
}

export type Devices = {
  "success": true
  "message"?: string
  "data": Array<{
      "id": string
      "userAgentSummary": string | null
      "lastActiveAt": string
      "createdAt": string
      "expiresAt": string
      "isCurrent": boolean
    }>
}

export type Enrollment = {
  "success": true
  "message"?: string
  "data": {
    "secret": string
    "uri": string
  }
}

export type Verify = {
  "totpCode": string
}

export type Disable = {
  "totpCode": string
  "currentPassword": string
}

export type Mfa = {
  "success": true
  "message"?: string
  "data": {
    "mfaEnabled": boolean
  }
}

export type Apply = {
  "name": string
  "email": string
  "discord"?: string
  "experience"?: string
  "availability"?: string
  "reason"?: string
}

export type Submitted = {
  "success": true
  "message"?: string
  "data": {
    "id": string
    "status": "pending" | "approved" | "rejected"
    "createdAt": string
    "receipt": string
  }
}

export type Receipt = {
  "receipt": string
}

export type ApplicationStatus = {
  "success": true
  "message"?: string
  "data": {
      "status": "pending" | "approved" | "rejected"
      "created_at": string
    } | null
}

export type Applications = {
  "success": true
  "message"?: string
  "data": Array<{
      "id": string
      "name": string
      "email": string
      "status": "pending" | "approved" | "rejected"
      "created_at": string
      "discord"?: string | null
      "experience"?: string | null
      "availability"?: string | null
      "reason"?: string | null
      "note"?: string | null
      "reviewed_by"?: string | null
      "reviewed_at"?: string | null
      "reviewer_name"?: string | null
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type Application = {
  "success": true
  "message"?: string
  "data": {
    "id": string
    "name": string
    "email": string
    "status": "pending" | "approved" | "rejected"
    "created_at": string
    "discord"?: string | null
    "experience"?: string | null
    "availability"?: string | null
    "reason"?: string | null
    "note"?: string | null
    "reviewed_by"?: string | null
    "reviewed_at"?: string | null
    "reviewer_name"?: string | null
  }
}

export type Review = {
  "status": "pending" | "approved" | "rejected"
  "note"?: string
}

export type Search = {
  "search"?: string
  "status"?: "pending" | "approved" | "rejected"
  "page"?: number
  "limit"?: number
}

export type ShipCreate = {
  "name": string
  "ship": string
  "callsign"?: string
  "image"?: string
  "category"?: "combat" | "transport" | "explore" | "support"
  "description"?: string
  "status"?: "available" | "borrowed" | "inMission" | "maintenance"
  "value"?: number
}

export type ShipUpdate = {
  "name"?: string
  "ship"?: string
  "callsign"?: string
  "image"?: string
  "category"?: "combat" | "transport" | "explore" | "support"
  "description"?: string
  "status"?: "available" | "borrowed" | "inMission" | "maintenance"
  "value"?: number
}

export type Ship = {
  "success": true
  "message"?: string
  "data": {
    "name": string
    "ship": string
    "callsign"?: string | null
    "image"?: string | null
    "category"?: "combat" | "transport" | "explore" | "support"
    "description"?: string | null
    "status"?: "available" | "borrowed" | "inMission" | "maintenance"
    "value": number | string
    "id": string
    "created_at"?: string
  }
}

export type Fleet = {
  "success": true
  "message"?: string
  "data": Array<{
      "name": string
      "ship": string
      "callsign"?: string | null
      "image"?: string | null
      "category"?: "combat" | "transport" | "explore" | "support"
      "description"?: string | null
      "status"?: "available" | "borrowed" | "inMission" | "maintenance"
      "value": number | string
      "id": string
      "created_at"?: string
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type FleetStats = {
  "success": true
  "message"?: string
  "data": {
    "totalShips": number
    "totalValue": number | string
    "byCategory": Record<string, number>
    "byStatus": Record<string, number>
  }
}

export type EventCreate = {
  "title": string
  "start_time": string
  "end_time"?: string | null
  "description"?: string
  "location"?: string
  "status"?: "upcoming" | "ongoing" | "completed" | "cancelled"
}

export type EventUpdate = {
  "title"?: string
  "start_time"?: string
  "end_time"?: string | null
  "description"?: string
  "location"?: string
  "status"?: "upcoming" | "ongoing" | "completed" | "cancelled"
}

export type Event = {
  "success": true
  "message"?: string
  "data": {
    "title": string
    "start_time": string
    "end_time"?: string | null
    "description"?: string | null
    "location"?: string | null
    "status"?: "upcoming" | "ongoing" | "completed" | "cancelled"
    "id": string
    "participantCount": number
    "joined": boolean
    "isCreator": boolean
  }
}

export type Events = {
  "success": true
  "message"?: string
  "data": Array<{
      "title": string
      "start_time": string
      "end_time"?: string | null
      "description"?: string | null
      "location"?: string | null
      "status"?: "upcoming" | "ongoing" | "completed" | "cancelled"
      "id": string
      "participantCount": number
      "joined": boolean
      "isCreator": boolean
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type MemberCreate = {
  "name": string
  "role": string
  "intro"?: string
  "avatar"?: string
  "joinDate"?: string
  "status"?: "active" | "inactive" | "retired"
}

export type MemberUpdate = {
  "name"?: string
  "role"?: string
  "intro"?: string
  "avatar"?: string
  "status"?: "active" | "inactive" | "retired"
}

export type Member = {
  "success": true
  "message"?: string
  "data": {
    "name": string
    "role": string
    "intro"?: string | null
    "avatar"?: string | null
    "status"?: "active" | "inactive" | "retired"
    "id": string
    "created_at"?: string
    "join_date"?: string | null
  }
}

export type Members = {
  "success": true
  "message"?: string
  "data": Array<{
      "name": string
      "role": string
      "intro"?: string | null
      "avatar"?: string | null
      "status"?: "active" | "inactive" | "retired"
      "id": string
      "created_at"?: string
      "join_date"?: string | null
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type PilotCreate = {
  "name": string
  "callsign": string
  "ship": string
  "missions"?: number
  "kills"?: number
  "description"?: string
  "image"?: string
  "status"?: "active" | "inactive" | "kia"
}

export type PilotUpdate = {
  "name"?: string
  "callsign"?: string
  "ship"?: string
  "missions"?: number
  "kills"?: number
  "description"?: string
  "image"?: string
  "status"?: "active" | "inactive" | "kia"
}

export type Pilot = {
  "success": true
  "message"?: string
  "data": {
    "name": string
    "callsign": string
    "ship": string
    "missions"?: number
    "kills"?: number
    "description"?: string | null
    "image"?: string | null
    "status"?: "active" | "inactive" | "kia"
    "id": string
    "created_at"?: string
  }
}

export type Pilots = {
  "success": true
  "message"?: string
  "data": Array<{
      "name": string
      "callsign": string
      "ship": string
      "missions"?: number
      "kills"?: number
      "description"?: string | null
      "image"?: string | null
      "status"?: "active" | "inactive" | "kia"
      "id": string
      "created_at"?: string
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type ProjectCreate = {
  "name": string
  "period"?: string
  "description"?: string
  "status"?: "planning" | "active" | "completed" | "cancelled"
  "progress"?: number
  "participants"?: number
}

export type ProjectUpdate = {
  "name"?: string
  "period"?: string
  "description"?: string
  "status"?: "planning" | "active" | "completed" | "cancelled"
  "progress"?: number
  "participants"?: number
}

export type Project = {
  "success": true
  "message"?: string
  "data": {
    "name": string
    "period"?: string | null
    "description"?: string | null
    "status"?: "planning" | "active" | "completed" | "cancelled"
    "progress"?: number
    "participants"?: number
    "id": string
    "created_at"?: string
  }
}

export type Projects = {
  "success": true
  "message"?: string
  "data": Array<{
      "name": string
      "period"?: string | null
      "description"?: string | null
      "status"?: "planning" | "active" | "completed" | "cancelled"
      "progress"?: number
      "participants"?: number
      "id": string
      "created_at"?: string
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type Settings = {
  "success": true
  "message"?: string
  "data": {
    "siteName"?: string
    "siteDescription"?: string
    "contactEmail"?: string
  }
}

export type SettingsUpdate = {
  "siteName"?: string
  "siteDescription"?: string
  "contactEmail"?: string
}

export type Stats = {
  "success": true
  "message"?: string
  "data": {
    "stats": Array<{
        "id": number
        "title": string
        "value": number | string
        "icon": string
        "sort_order": number
      }>
    "summary": {
      "activeMembers": number
      "activeProjects": number
      "activePilots": number
      "totalMissions": number | string
    }
  }
}

export type ActivityLogs = {
  "success": true
  "message"?: string
  "data": Array<{
      "id": string
      "action": string
      "user_id": string | null
      "entity_type": string | null
      "entity_id": string | null
      "created_at": string
      "details": unknown
      "username"?: string | null
    }>
  "pagination": {
    "total": number
    "limit": number
    "offset": number
    "hasMore": boolean
  }
}

export type ActivityExport = Array<{
    "id": string
    "action": string
    "user_id": string | null
    "entity_type": string | null
    "entity_id": string | null
    "created_at": string
    "details": unknown
    "username"?: string | null
  }>

export type MonitorMetrics = {
  "success": true
  "message"?: string
  "data": {
    "latest": Record<string, unknown> | null
    "history": Array<Record<string, unknown>>
    "rules": Array<Record<string, unknown>>
    "alerts": {
      "active": number
      "critical": number
      "latest": Array<{
          "id": string
          "rule": string
          "severity": "warn" | "critical"
          "status": "active" | "acked" | "resolved"
          "metricValue": number
          "threshold": number
          "hitCount": number
          "message": string
          "createdAt": number
          "updatedAt": number
          "resolvedAt": number | null
          "ackBy": string | null
          "snapshot": {
            "sample": Record<string, unknown>
            "recentErrors": Array<Record<string, unknown>>
            "triggeredAt": number
          }
        }>
    }
    "requests": Record<string, unknown>
    "scheduler": Record<string, unknown> | null
  }
}

export type MonitorHealth = {
  "success": true
  "message"?: string
  "data": {
    "scheduler": Record<string, unknown> | null
    "collector": Record<string, unknown>
    "note": string | null
  }
}

export type Alerts = {
  "success": true
  "message"?: string
  "data": Array<{
      "id": string
      "rule": string
      "severity": "warn" | "critical"
      "status": "active" | "acked" | "resolved"
      "metricValue": number
      "threshold": number
      "hitCount": number
      "message": string
      "createdAt": number
      "updatedAt": number
      "resolvedAt": number | null
      "ackBy": string | null
      "snapshot": {
        "sample": Record<string, unknown>
        "recentErrors": Array<Record<string, unknown>>
        "triggeredAt": number
      }
    }>
}

export type Alert = {
  "success": true
  "message"?: string
  "data": {
    "id": string
    "rule": string
    "severity": "warn" | "critical"
    "status": "active" | "acked" | "resolved"
    "metricValue": number
    "threshold": number
    "hitCount": number
    "message": string
    "createdAt": number
    "updatedAt": number
    "resolvedAt": number | null
    "ackBy": string | null
    "snapshot": {
      "sample": Record<string, unknown>
      "recentErrors": Array<Record<string, unknown>>
      "triggeredAt": number
    }
  }
}

export type Report = {
  "requestId"?: string | null
  "message"?: string | null
  "browser"?: Record<string, unknown> | null
  "payload"?: Record<string, unknown> | null
  "category"?: "frontend_error" | "slow_page" | "api_failure" | "manual"
}

export type ReportSaved = {
  "success": true
  "message"?: string
  "data": {
    "id": string
  }
}

export type Reports = {
  "success": true
  "message"?: string
  "data": Array<{
      "requestId"?: string | null
      "message"?: string | null
      "browser"?: Record<string, unknown> | null
      "payload"?: Record<string, unknown> | null
      "category"?: "frontend_error" | "slow_page" | "api_failure" | "manual"
      "id": string
      "createdAt": number
    }>
}

export type AiHealth = {
  "status": "ok"
  "providers": Array<string>
  "models": Record<string, string>
}

export type Retrieve = {
  "question": string
  "history"?: Array<{
      "role": string
      "content": string
    }>
  "sourceType"?: string
}

export type Rag = {
  "content": string
  "sources": Array<{
      "id": string | number
      "content": string
      "sourceType": string
      "sourceId": string
      "metadata": Record<string, unknown>
      "similarity": number
    }>
  "usage"?: {
    "totalTokens": number
  }
}

export type Session = {
  "sessionId": string
  "welcome": string
}

export type RecruiterChat = {
  "sessionId": string
  "message": string
}

export type Suggest = {
  "sessionId": string
}

export type Suggestions = {
  "suggestions": Array<string>
}

export type AgentChat = {
  "message": string
  "history"?: Array<{
      "role": string
      "content": string
    }>
}

export type Stream = string

export type McpDiscovery = {
  "authRequired": boolean
  "server": string
  "transport": string
  "usage": string
}

export type RpcRequest = {
  "jsonrpc": "2.0"
  "id": string | number | null
  "method": string
  "params"?: Record<string, unknown>
}

export type RpcResponse = {
    "jsonrpc": "2.0"
    "id": string | number | null
    "result": unknown
  } | {
    "jsonrpc": "2.0"
    "id": string | number | null
    "error": {
      "code": number
      "message": string
      "data"?: unknown
    }
  }

export type AdminAction = {
  "confirmPassword": string
}

export type Calendar = string

export type CacheStats = {
  "success": true
  "message"?: string
  "data": Record<string, unknown>
}

export type CacheCleared = {
  "success": true
  "message"?: string
  "mode": string
}

export type Rum = {
    "metric": "LCP" | "CLS" | "INP" | "FCP" | "TTFB" | "FID"
    "value": number
  } | Array<{
      "metric": "LCP" | "CLS" | "INP" | "FCP" | "TTFB" | "FID"
      "value": number
    }>

export type Analytics = {
    "event": string
    "properties"?: Record<string, unknown>
  } | Array<{
      "event": string
      "properties"?: Record<string, unknown>
    }>
