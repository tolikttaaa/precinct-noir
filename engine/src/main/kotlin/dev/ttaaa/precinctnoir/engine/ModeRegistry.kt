package dev.ttaaa.precinctnoir.engine

import dev.ttaaa.precinctnoir.engine.core.api.AnyMode
import dev.ttaaa.precinctnoir.engine.core.api.ErasedMode
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList
import dev.ttaaa.precinctnoir.engine.modes.killerinspector.ShadowDuel
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRing

/** Every playable mode, in release order. */
object ModeRegistry {
    val modes: List<AnyMode> = listOf(ErasedMode(ShadowDuel), ErasedMode(SpyRing), ErasedMode(HitList), ErasedMode(CatBurglar))

    fun byId(id: String): AnyMode? = modes.firstOrNull { it.id == id }
}
