import { useLocalSearchParams } from 'expo-router';
import { GroupInfo } from '@/screens/chat';
export default function Group() { const { id } = useLocalSearchParams<{ id: string }>(); return <GroupInfo id={id} home="/groups" />; }
