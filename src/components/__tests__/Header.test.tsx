import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '../Header';
import { createMockAuthStore } from '../../test/mocks';

// Mock useAuthStore
const authStore = createMockAuthStore();

vi.mock('../../store/authStore', () => ({
  useAuthStore: (selector?: (state: typeof authStore) => unknown) => {
    if (typeof selector === 'function') return selector(authStore);
    return authStore;
  },
}));

// Mock StorageSettings 组件（简化渲染，注意 Header 使用命名导入）
vi.mock('../StorageSettings', () => ({
  StorageSettings: () => <div data-testid="storage-settings">StorageSettings</div>,
}));

// Mock supabase client
vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}));

describe('Header', () => {
  const onTabChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    authStore.user = null;
    authStore.isLoading = false;
  });

  // ========== Tab 导航 ==========
  describe('Tab 导航', () => {
    it('应渲染"训练"和"原文库"两个 tab', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      expect(screen.getByRole('button', { name: /训练/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /原文库/ })).toBeInTheDocument();
    });

    it('不应渲染"历史记录" tab', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      expect(screen.queryByRole('button', { name: /历史记录/ })).not.toBeInTheDocument();
    });

    it('practice tab 应在 activeTab="practice" 时高亮', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      const practiceBtn = screen.getByRole('button', { name: /训练/ });
      expect(practiceBtn.className).toMatch(/bg-white/);
    });

    it('originals tab 应在 activeTab="originals" 时高亮', () => {
      render(<Header activeTab="originals" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      const originalsBtn = screen.getByRole('button', { name: /原文库/ });
      expect(originalsBtn.className).toMatch(/bg-white/);
    });

    it('点击"原文库"应调用 onTabChange("originals")', async () => {
      const user = userEvent.setup();
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      await user.click(screen.getByRole('button', { name: /原文库/ }));
      expect(onTabChange).toHaveBeenCalledWith('originals');
    });

    it('点击"训练"应调用 onTabChange("practice")', async () => {
      const user = userEvent.setup();
      render(<Header activeTab="originals" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      await user.click(screen.getByRole('button', { name: /训练/ }));
      expect(onTabChange).toHaveBeenCalledWith('practice');
    });
  });

  // ========== 认证状态 ==========
  describe('认证状态', () => {
    it('未登录时应显示"登录/注册"按钮', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      expect(screen.getByRole('button', { name: /登录\/注册/ })).toBeInTheDocument();
    });

    it('已登录时应显示用户名称', () => {
      authStore.user = {
        id: 'user-1',
        email: 'test@example.com',
        username: '测试用户',
        avatar_url: null,
      };

      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      // 不应显示"登录/注册"按钮
      expect(screen.queryByRole('button', { name: /登录/ })).not.toBeInTheDocument();
      // 应显示用户名
      expect(screen.getByText(/测试用户/)).toBeInTheDocument();
    });

    it('展开用户菜单后应显示退出登录按钮', async () => {
      const user = userEvent.setup();
      authStore.user = {
        id: 'user-1',
        email: 'test@example.com',
        username: '测试用户',
        avatar_url: null,
      };

      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      // 先点击用户按钮展开下拉菜单
      const userButton = screen.getByText('测试用户').closest('button');
      expect(userButton).toBeInTheDocument();
      await user.click(userButton!);

      // 现在应能看到退出登录
      expect(screen.getByRole('button', { name: /退出登录/ })).toBeInTheDocument();
    });
  });

  // ========== StorageSettings ==========
  describe('StorageSettings', () => {
    it('应渲染 StorageSettings 组件', () => {
      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      expect(screen.getByTestId('storage-settings')).toBeInTheDocument();
    });
  });

  // ========== 边界 ==========
  describe('边界情况', () => {
    it('onTabChange 正常工作', () => {
      expect(() => {
        render(<Header activeTab="practice" onTabChange={vi.fn()} onAuthClick={vi.fn()} />);
      }).not.toThrow();
    });

    it('用户无 username 时应显示 email 前缀', () => {
      authStore.user = {
        id: 'user-1',
        email: 'test@example.com',
        username: null,
        avatar_url: null,
      };

      render(<Header activeTab="practice" onTabChange={onTabChange} onAuthClick={vi.fn()} />);

      // 应显示 email 的 @ 前部分
      expect(screen.getByText(/test/)).toBeInTheDocument();
    });
  });
});
