import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { exampleComments, type newsQuestions } from '../mock/news-questions';
import { MAX_QUESTION_REPLY, useAppStore } from '../state/app-store';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text, TextInput } from './AppText';

function ReportMenu({ kind, onReport }: { kind: '답변' | '댓글'; onReport: () => void }) {
  const [open, setOpen] = useState(false);
  const t = useTheme();
  return <View style={styles.controls}>
    {open && <Pressable accessibilityRole="button" onPress={() => { setOpen(false); onReport(); }} style={styles.action}>
      <Text style={[TYPE.supporting, { color: t.danger }]}>{kind} 신고하기</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel={kind + ' 더보기'} accessibilityState={{ expanded: open }}
      onPress={() => setOpen(!open)} style={styles.action}>
      <Ionicons name="ellipsis-horizontal" size={18} color={t.sub} />
    </Pressable>
  </View>;
}

function OwnPost({ kind, text, onSave, onDelete, children }: {
  kind: '댓글' | '답변'; text: string; onSave: (value: string) => void; onDelete: () => void; children?: React.ReactNode;
}) {
  const t = useTheme();
  const [mode, setMode] = useState<'read' | 'menu' | 'edit' | 'delete'>('read');
  const [draft, setDraft] = useState('');
  const editing = mode === 'edit';
  function save() {
    if (!draft.trim()) return;
    onSave(draft);
    setMode('read');
    Keyboard.dismiss();
  }
  return <>
    <View style={styles.byline}>
      <Text style={[kind === '댓글' ? TYPE.supporting : TYPE.action, { color: t.sub }]}>내 {kind} · 익명</Text>
      {editing ? <Pressable accessibilityRole="button" onPress={() => setMode('read')} style={styles.action}>
        <Text style={[TYPE.action, { color: t.sub }]}>취소</Text>
      </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={`내 ${kind} 더보기`}
        accessibilityState={{ expanded: mode === 'menu' }} onPress={() => setMode(mode === 'read' ? 'menu' : 'read')} style={styles.action}>
        <Ionicons name="ellipsis-horizontal" size={20} color={t.sub} />
      </Pressable>}
    </View>
    {editing ? <View style={[styles.compose, { backgroundColor: t.fill }]}>
      <TextInput accessibilityLabel={`내 ${kind} 수정`} autoFocus value={draft} onChangeText={setDraft}
        maxLength={MAX_QUESTION_REPLY} style={[styles.input, { color: t.ink }]} returnKeyType="done" onSubmitEditing={save} />
      <Pressable accessibilityRole="button" accessibilityLabel="수정 저장" disabled={!draft.trim()} onPress={save} style={styles.action}>
        <Text style={[TYPE.action, { color: draft.trim() ? t.mark : t.sub }]}>저장</Text>
      </Pressable>
    </View> : <Text style={[TYPE.body, { color: t.ink }]}>{text}</Text>}
    {mode === 'menu' && <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={() => { setDraft(text); setMode('edit'); }} style={styles.action}>
        <Text style={[TYPE.action, { color: t.ink }]}>수정하기</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setMode('delete')} style={styles.action}>
        <Text style={[TYPE.action, { color: t.danger }]}>삭제하기</Text>
      </Pressable>
    </View>}
    {mode === 'delete' && <View style={[styles.confirm, { backgroundColor: t.fill }]}>
      <Text style={[TYPE.label, { color: t.ink }]}>이 {kind}을 지울까요?</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => setMode('read')} style={styles.action}>
          <Text style={[TYPE.action, { color: t.sub }]}>취소</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDelete} style={styles.action}>
          <Text style={[TYPE.action, { color: t.danger }]}>삭제</Text>
        </Pressable>
      </View>
    </View>}
    {!editing && children}
  </>;
}

function AnswerDiscussion({ questionId, answerKey, initiallyOpen, children }: {
  questionId: string; answerKey: string; initiallyOpen?: boolean; children?: React.ReactNode;
}) {
  const router = useRouter();
  const t = useTheme();
  const [open, setOpen] = useState(!!initiallyOpen);
  const [draft, setDraft] = useState('');
  const mine = useAppStore(s => s.questionActivity[questionId]?.comments?.[answerKey]);
  const add = useAppStore(s => s.addQuestionComment);
  const change = useAppStore(s => s.changeOwnComment);
  const others = exampleComments[questionId]?.[answerKey] ?? [];
  const count = others.length + (mine?.length ?? 0);
  function submit() {
    if (!draft.trim()) return;
    add(questionId, answerKey, draft);
    setDraft('');
    Keyboard.dismiss();
  }
  return <View>
    <View style={styles.controls}>
      {children}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={[styles.action, styles.like]} onPress={() => setOpen(!open)}>
        <Ionicons name="chatbubble-outline" size={16} color={t.sub} />
        <Text style={[TYPE.supporting, { color: t.sub }]}>{count ? '댓글 ' + count : '댓글 달기'}</Text>
      </Pressable>
    </View>
    {open && <View style={[styles.discussion, { borderColor: t.line }]}>
      {others.map(comment => <View key={comment.key}>
        <View style={styles.byline}>
          <Text style={[TYPE.supporting, { color: t.sub }]}>익명</Text>
          <ReportMenu kind="댓글" onReport={() => router.push({ pathname: '/report', params: {
            question: questionId, answer: answerKey, comment: comment.key,
          } })} />
        </View>
        <Text style={[TYPE.body, { color: t.ink }]}>{comment.text}</Text>
      </View>)}
      {mine?.map(comment => <View key={comment.key} style={styles.ownComment}>
        <OwnPost kind="댓글" text={comment.text} onSave={text => change(questionId, answerKey, comment.key, { text })}
          onDelete={() => change(questionId, answerKey, comment.key, 'delete')} />
      </View>)}
      <View style={[styles.compose, { backgroundColor: t.fill }]}>
        <TextInput accessibilityLabel="익명 댓글 입력" placeholder="익명으로 댓글 남기기" placeholderTextColor={t.sub}
          style={[styles.input, { color: t.ink }]} value={draft} onChangeText={setDraft}
          maxLength={MAX_QUESTION_REPLY} returnKeyType="done" onSubmitEditing={submit} />
        <Pressable accessibilityRole="button" accessibilityLabel="댓글 게시" style={styles.action} disabled={!draft.trim()} onPress={submit}>
          <Text style={[TYPE.action, { color: draft.trim() ? t.mark : t.sub }]}>게시</Text>
        </Pressable>
      </View>
    </View>}
  </View>;
}

export function QuestionThread({ question, openAnswer }: { question: (typeof newsQuestions)[number]; openAnswer?: string }) {
  const router = useRouter();
  const t = useTheme();
  const activity = useAppStore(s => s.questionActivity[question.id]);
  const save = useAppStore(s => s.saveQuestionAnswer);
  const remove = useAppStore(s => s.deleteQuestionAnswer);
  const toggle = useAppStore(s => s.toggleQuestionLike);
  const [draft, setDraft] = useState('');
  const canPost = !!draft.trim();

  function submit() {
    if (!canPost) return;
    save(question.id, draft, 'post');
    setDraft('');
    Keyboard.dismiss();
  }

  const composer = <View style={[styles.compose, { backgroundColor: t.fill }]}>
    <TextInput accessibilityLabel="익명으로 공개할 한 줄 답변"
      placeholder="익명으로 한 줄 남기기"
      placeholderTextColor={t.sub} style={[styles.input, { color: t.ink }]} value={draft} onChangeText={setDraft}
      maxLength={MAX_QUESTION_REPLY} returnKeyType="done" onSubmitEditing={submit} />
    <Pressable accessibilityRole="button" accessibilityLabel="익명으로 게시" disabled={!canPost}
      accessibilityState={{ disabled: !canPost }} onPress={submit} style={styles.action}>
      <Text style={[TYPE.action, { color: canPost ? t.mark : t.sub }]}>게시</Text>
    </Pressable>
  </View>;

  return <View style={styles.section}>
    <Text accessibilityRole="header" style={[TYPE.title, styles.prompt, { color: t.ink }]}>{question.prompt}</Text>
    {!activity?.answer && composer}
    <Text accessibilityRole="header" style={[TYPE.label, styles.listTitle, { color: t.ink }]}>한 줄 답변 {question.replies.length + (activity?.answer ? 1 : 0)}</Text>
    {activity?.answer && <View style={[styles.row, { borderTopColor: t.line }]}>
      <OwnPost kind="답변" text={activity.answer} onSave={text => save(question.id, text, 'edit')}
        onDelete={() => remove(question.id)}>
        <AnswerDiscussion questionId={question.id} answerKey="mine" />
      </OwnPost>
    </View>}
    {question.replies.map((reply, index) => {
      const liked = activity?.likes.includes(reply.key) ?? false;
      const color = liked ? t.mark : t.sub;
      const count = reply.likes + Number(liked);
      return <View key={reply.key} style={[styles.row, { borderTopColor: t.line }]}>
        <View style={styles.byline}>
          <Text style={[TYPE.action, { color: t.sub }]}>익명</Text>
          <ReportMenu kind="답변" onReport={() => router.push({ pathname: '/report', params: {
            question: question.id, answer: reply.key,
          } })} />
        </View>
        <Text style={[TYPE.body, { color: t.ink }]}>{reply.text}</Text>
        <AnswerDiscussion questionId={question.id} answerKey={reply.key} initiallyOpen={openAnswer === reply.key}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: liked }}
            accessibilityLabel={`${index + 1}번째 답변 좋아요${liked ? ' 취소' : ''}, ${count}개`}
            onPress={() => toggle(question.id, reply.key)} style={[styles.action, styles.like]}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color={color} />
            <Text style={[TYPE.supporting, { color }]}>{count}</Text>
          </Pressable>
        </AnswerDiscussion>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  discussion: { borderLeftWidth: 2, paddingLeft: SPACE.m, marginLeft: SPACE.xs, gap: SPACE.s },
  ownComment: { gap: SPACE.xs, paddingVertical: SPACE.s },
  section: { marginHorizontal: SPACE.l, marginVertical: SPACE.m },
  prompt: { marginTop: SPACE.s, marginBottom: SPACE.l },
  compose: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingHorizontal: SPACE.m },
  input: { flex: 1, minWidth: 0, height: 48 },
  action: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACE.l },
  confirm: { borderRadius: 12, paddingHorizontal: SPACE.m, paddingTop: SPACE.m },
  listTitle: { marginTop: SPACE.xl, marginBottom: SPACE.s },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.s, paddingBottom: SPACE.l, gap: SPACE.xs },
  byline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  like: { flexDirection: 'row', gap: SPACE.xs },
});
