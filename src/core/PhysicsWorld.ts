import * as CANNON from 'cannon-es';
import { StaticGrid } from './StaticGrid';

/**
 * The solid shapes of the city, for rays. Nothing in it is simulated: the rider, the loose board and falls
 * move themselves and ask it what is in the way, so there is no step to run.
 */
export class PhysicsWorld {
  readonly world: CANNON.World;
  private readonly grid = new StaticGrid();

  constructor() {
    this.world = new CANNON.World();
    this.world.broadphase = this.grid;
  }

  /** After bodies have been moved by hand */
  refresh(): void { this.grid.refresh(); }
}
