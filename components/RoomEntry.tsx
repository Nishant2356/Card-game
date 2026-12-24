import { useSocketContext } from "@/context/SocketContext";
import Link from "next/link";
import { ArrowRight, KeyRound, UserRound } from "lucide-react";
import { RoomStage } from "./ArenaFrame";

type Props = {
  host: boolean;
  playerName: string;
  roomId: string;
  error: string | null;
  setPlayerName: (value: string) => void;
  setRoomId: (value: string) => void;
  onSubmit: () => void;
};

export default function RoomEntry({ host, playerName, roomId, error, setPlayerName, setRoomId, onSubmit }: Props) {
  const { connected } = useSocketContext();
  return (
    <RoomStage navigation>
      <nav aria-label="Room options" className="room-tabs">
        <Link href="/create-room-page" aria-current={host ? "page" : undefined}>Create</Link>
        <Link href="/join-room-page" aria-current={!host ? "page" : undefined}>Join</Link>
      </nav>
      <h1>{host ? <>Create <em>room</em></> : <>Join <em>room</em></>}</h1>
      <p className="room-intro">{host ? "Choose a room ID and share it with your rival." : "Enter your rival’s room ID to meet them in the lobby."}</p>
      <form onSubmit={event => { event.preventDefault(); if (connected) onSubmit(); }}>
        <label htmlFor="player-name">Your name</label>
        <div className="room-input"><UserRound/><input id="player-name" value={playerName} required={!host} onChange={e => setPlayerName(e.target.value)} placeholder={host ? "Player 1" : "Enter your name"} autoComplete="nickname"/></div>
        <label htmlFor="room-id">Room ID</label>
        <div className="room-input"><KeyRound/><input id="room-id" required value={roomId} onChange={e => setRoomId(e.target.value)} placeholder={host ? "Choose a room ID" : "Enter room ID"} autoComplete="off" spellCheck={false}/></div>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button className="arena-action disabled:opacity-50" disabled={!connected} type="submit">{host ? "Create room" : "Join room"}<ArrowRight size={18}/></button>
      </form>
    </RoomStage>
  );
}
