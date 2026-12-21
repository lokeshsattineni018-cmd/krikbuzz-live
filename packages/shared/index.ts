export const OVERS = 5;
export const INTERVAL = 2500;
export type Outcome = 'dot'|'one'|'two'|'three'|'four'|'six'|'wicket'|'wide'|'noBall'|'noBallFour';
export type Batter = {name:string; runs:number; balls:number; fours:number; sixes:number; out:boolean};
export type Bowler = {name:string; runs:number; legal:number; wickets:number};
export type State = {
 id:'demo'; cycle:number; seq:number; innings:1|2; status:'playing'|'break'|'finished';
 teams:string[]; batting:string; bowling:string; maxOvers:5;
 runs:number; wickets:number; extras:number; legal:number; overs:string;
 striker:number; nonStriker:number; bowler:number; batters:Batter[]; bowlers:Bowler[];
 target:number|null; remainingRuns:number|null; remainingBalls:number; result:string|null;
 rate:number; requiredRate:number|null; freeHit:boolean; createdAt:number; updatedAt:number;
};
export type Ball = {
 type:'ball'; matchId:'demo'; cycle:number; seq:number; innings:1|2; over:number; ball:number;
 batter:string; bowler:string; runs:number; extras:number; extraType:'wide'|'noBall'|null;
 totalRuns:number; wicket:boolean; dismissal:'bowled'|null; legal:boolean; outcome:Outcome;
 commentaryStatus:'pending'|'ready'; timestamp:number; score:State;
};
