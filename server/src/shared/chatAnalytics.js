/**
 * 浏览器和接收端共享的对话事件名；此模块必须保持纯数据，不引入后端依赖。
 * *_turn 沿用原有成功轮次口径。一次实际请求只对应一次尝试和一个结果。
 */
export const CHAT_EVENTS = {
  recruiter: {
    attempt: 'recruiter_chat_attempt',
    success: 'recruiter_chat_turn',
    failure: 'recruiter_chat_fail',
    cancel: 'recruiter_chat_cancel',
  },
  agent: {
    attempt: 'agent_chat_attempt',
    success: 'agent_chat_turn',
    failure: 'agent_chat_fail',
    cancel: 'agent_chat_cancel',
  },
}
