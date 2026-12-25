import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '@/screens/chat';
export default function TeamChat() { const { id } = useLocalSearchParams<{ id: string }>(); return <ChatScreen key={id} id={id} info={`/team/chat-info/${id}`} home="/team/programs" />; }
