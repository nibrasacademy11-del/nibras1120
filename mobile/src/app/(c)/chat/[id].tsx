import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '@/screens/chat';
export default function Chat() { const { id } = useLocalSearchParams<{ id: string }>(); return <ChatScreen key={id} id={id} info={`/group/${id}`} home="/groups" />; }
