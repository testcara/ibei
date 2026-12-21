import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '../Header';

vi.mock('../StorageSettings', () => ({
  StorageSettings: () => <div data-testid="storage-settings">StorageSettings</div>,
}));

describe('Header', () => {
  const onTabChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Tab 导航', () => {
    it('应渲染"训练"和"原文库"两个 tab', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      expect(screen.getByRole('button', { name: /训练/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /原文库/ })).toBeInTheDocument();
    });

    it('不应渲染"历史记录" tab', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      expect(screen.queryByRole('button', { name: /历史记录/ })).not.toBeInTheDocument();
    });

    it('practice tab 应在 activeTab="practice" 时高亮', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      expect(screen.getByRole('button', { name: /训练/ }).className).toMatch(/bg-white/);
    });

    it('originals tab 应在 activeTab="originals" 时高亮', () => {
      render(<Header activeTab="originals" onTabChange={onTabChange} />);

      expect(screen.getByRole('button', { name: /原文库/ }).className).toMatch(/bg-white/);
    });

    it('点击"原文库"应调用 onTabChange("originals")', async () => {
      const user = userEvent.setup();
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      await user.click(screen.getByRole('button', { name: /原文库/ }));
      expect(onTabChange).toHaveBeenCalledWith('originals');
    });

    it('点击"训练"应调用 onTabChange("practice")', async () => {
      const user = userEvent.setup();
      render(<Header activeTab="originals" onTabChange={onTabChange} />);

      await user.click(screen.getByRole('button', { name: /训练/ }));
      expect(onTabChange).toHaveBeenCalledWith('practice');
    });
  });

  describe('无登录入口', () => {
    it('不应显示"登录/注册"按钮', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      expect(screen.queryByRole('button', { name: /登录|注册|退出登录/ })).not.toBeInTheDocument();
    });
  });

  describe('StorageSettings', () => {
    it('应渲染 StorageSettings 组件', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} />);

      expect(screen.getByTestId('storage-settings')).toBeInTheDocument();
    });
  });
});
