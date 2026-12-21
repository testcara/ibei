import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarkdownContent } from '../MarkdownContent';

// ============================================================
// Mock react-markdown 及其插件
// 注意：vi.mock 工厂函数会被提升到文件顶部，因此不能引用外部变量
// ============================================================
vi.mock('react-markdown', () => ({
  default: ({
    children,
    remarkPlugins,
    rehypePlugins,
  }: {
    children: string;
    remarkPlugins?: unknown[];
    rehypePlugins?: unknown[];
  }) => {
    return (
      <div
        data-testid="react-markdown"
        data-remark={remarkPlugins?.length}
        data-rehype={rehypePlugins?.length}
      >
        {children}
      </div>
    );
  },
}));

vi.mock('remark-gfm', () => ({
  default: vi.fn(() => 'remark-gfm'),
}));

vi.mock('remark-breaks', () => ({
  default: vi.fn(() => 'remark-breaks'),
}));

vi.mock('rehype-raw', () => ({
  default: vi.fn(() => 'rehype-raw'),
}));

describe('MarkdownContent', () => {
  it('渲染纯文本内容', () => {
    render(<MarkdownContent content="纯文本内容" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('纯文本内容');
  });

  it('渲染加粗文本 **bold**', () => {
    render(<MarkdownContent content="**bold**" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('**bold**');
  });

  it('渲染斜体文本 *italic*', () => {
    render(<MarkdownContent content="*italic*" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('*italic*');
  });

  it('渲染标题 ## Heading', () => {
    render(<MarkdownContent content="## Heading" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('## Heading');
  });

  it('渲染 HTML 颜色 <span style="color:red">text</span>', () => {
    render(<MarkdownContent content='<span style="color:red">text</span>' />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('text');
  });

  it('渲染无序列表 - item', () => {
    render(<MarkdownContent content="- item" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('- item');
  });

  it('渲染有序列表 1. item', () => {
    render(<MarkdownContent content="1. item" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('1. item');
  });

  it('渲染引用 > quote', () => {
    render(<MarkdownContent content="> quote" />);
    expect(screen.getByTestId('react-markdown')).toHaveTextContent('> quote');
  });

  it('传递 remarkPlugins 和 rehypePlugins 给 ReactMarkdown', () => {
    render(<MarkdownContent content="test" />);
    const markdown = screen.getByTestId('react-markdown');
    expect(markdown).toHaveAttribute('data-remark', '2');
    expect(markdown).toHaveAttribute('data-rehype', '1');
  });

  it('应用自定义 className', () => {
    const { container } = render(<MarkdownContent content="test" className="custom-class" />);
    expect(container.firstChild).toHaveClass('custom-class');
  });

  it('默认包含 prose 和 prose-gray 类名', () => {
    const { container } = render(<MarkdownContent content="test" />);
    expect(container.firstChild).toHaveClass('prose');
    expect(container.firstChild).toHaveClass('prose-gray');
  });
});
