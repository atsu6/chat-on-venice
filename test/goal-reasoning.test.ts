import { describe, expect, it } from 'vitest';
import { goalModelEfforts, parseGoalModelReasoning, type GoalModel } from '../src/shared/goal-reasoning.js';

const glm: GoalModel = { id: 'z-ai/glm-5.3', name: 'GLM 5.3', created: 0, contextLength: 200000,
  reasoning: parseGoalModelReasoning({ supported_efforts: ['max', 'high', 'low'], default_effort: 'max', mandatory: true }) };

describe('catalogue-owned Goal reasoning', () => {
  it('keeps model-specific efforts and does not infer support from a GLM name', () => {
    expect(goalModelEfforts(glm)).toEqual(['max', 'high', 'low']);
    expect(goalModelEfforts({ ...glm, reasoning: undefined })).toEqual([]);
    expect(goalModelEfforts({ ...glm, reasoning: parseGoalModelReasoning({}) })).toEqual([]);
    expect(goalModelEfforts({ ...glm, reasoning: parseGoalModelReasoning({ supported_efforts: null, mandatory: true }) }))
      .toEqual(['max', 'xhigh', 'high', 'medium', 'low', 'minimal']);
  });
  it('bounds untrusted catalogue metadata and removes unsupported or duplicate efforts', () => {
    expect(parseGoalModelReasoning({ supported_efforts: ['high', 'invalid', 'high', {}, 'default', 'none'], default_effort: 'invalid' }))
      .toEqual({ mandatory: false, supportedEfforts: ['high', 'none'] });
    expect(parseGoalModelReasoning('high')).toBeUndefined();
    expect(parseGoalModelReasoning({ supported_efforts: Array(10000).fill('high') })?.supportedEfforts).toEqual(['high']);
  });

});
