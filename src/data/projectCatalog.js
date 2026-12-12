// Source list for the projects page and its featured journal excerpt.
export const projectCatalog = [
  {
    slug: 'escort-alpha',
    name: '商船护航 Alpha',
    status: 'active',
    date: '2026.07',
    description: 'Stanton 星系定期商船护航任务，保障贸易航线安全。',
    members: 24,
    type: '周期任务'
  },
  {
    slug: 'mining-bravo',
    name: '矿区防御 Bravo',
    status: 'active',
    date: '2026.06',
    description: 'Yela 小行星带矿区防御行动，防止海盗骚扰。',
    members: 16,
    type: '防御任务'
  },
  {
    slug: 'pyro-iii',
    name: 'Pyro 远征 III',
    status: 'active',
    date: '2026.05',
    description: '第三季度大规模 Pyro 星系探索远征，开辟新据点。',
    members: 48,
    type: '探索任务'
  },
  {
    slug: 'exercise-2026',
    name: '舰队战演习 2026',
    status: 'completed',
    date: '2026.04',
    description: '年度舰队战大规模演习，测试指挥体系与协作能力。',
    members: 64,
    type: '训练任务'
  },
  {
    slug: 'training-12',
    name: '新人训练营 #12',
    status: 'active',
    date: '2026.07',
    description: '为期两周的新飞行员培训计划，涵盖基础飞行与战术。',
    members: 12,
    type: '培训计划'
  },
  {
    slug: 'league-s4',
    name: '星际联赛 S4',
    status: 'planning',
    date: '2026.09',
    description: '第四季社区竞技联赛，与其他战队联合举办。',
    members: 32,
    type: '竞技活动'
  },
  {
    slug: 'deep-recon',
    name: 'Deep Space Recon',
    status: 'planning',
    date: '2026.08',
    description: '未探索星系深度侦察任务，收集星图数据。',
    members: 20,
    type: '探索任务'
  },
  {
    slug: 'base-gamma',
    name: '基地建设 Gamma',
    status: 'completed',
    date: '2026.03',
    description: 'Lagrangian 点前哨站建设，扩展舰队后勤网络。',
    members: 28,
    type: '建设任务'
  }
]

export const trainingProject = projectCatalog.find(item => item.slug === 'training-12')

// Short editorial copy of the training record; not an upcoming-event announcement.
export const trainingExcerpt = '两周的新人培训，练习基础飞行与战术。'
