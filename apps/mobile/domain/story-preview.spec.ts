import { describe, expect, it } from 'vitest';
import { storyPreview } from '../mock/story-preview';
import { shelfBooks } from './story-shelf';

describe('storyPreview — 서고 미리보기', () => {
  it('starts empty for the empty preview', () => {
    expect(storyPreview('story-empty')).toEqual([]);
  });
  it('fills two chapters with books for the filled and remove previews', () => {
    expect(shelfBooks(storyPreview('story-filled') ?? [])).toBe(2);
    expect(storyPreview('story-remove')).toEqual(storyPreview('story-filled'));
  });
  it('is not a story preview otherwise', () => {
    expect(storyPreview('home-after-greeting')).toBeNull();
    expect(storyPreview(null)).toBeNull();
  });
});
